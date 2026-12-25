create schema if not exists midad_private;

create table if not exists midad_private.admin_audit (
  id bigint generated always as identity primary key,
  actor_id uuid not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table midad_private.admin_audit enable row level security;
revoke all on schema midad_private from public, anon, authenticated;
revoke all on table midad_private.admin_audit from public, anon, authenticated;


create or replace function public.admin_dashboard_summary()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $body$
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;
  return jsonb_build_object(
    'accounts', (select count(*) from public.profiles),
    'students', (select count(*) from public.profiles where role = 'student'),
    'teachers', (select count(*) from public.profiles where role = 'teacher'),
    'enrollments', (select count(*) from public.enrollments),
    'used_codes', (select count(*) from public.codes where used_by is not null),
    'total_codes', (select count(*) from public.codes)
  );
end;
$body$;

revoke all on function public.admin_dashboard_summary() from public, anon, authenticated;
grant execute on function public.admin_dashboard_summary() to authenticated;

create or replace function public.admin_course_delete_preview(p_course_id bigint)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_preview jsonb;
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  select jsonb_build_object(
    'course_id', cr.id,
    'title', cr.title,
    'stage', cr.stage,
    'teacher_name', tr.name,
    'students', coalesce((
      select jsonb_agg(jsonb_build_object('name', pr.full_name) order by pr.full_name)
      from public.enrollments en
      join public.profiles pr on pr.id = en.user_id
      where en.course_id = cr.id
    ), '[]'::jsonb),
    'student_count', (select count(*) from public.enrollments en where en.course_id = cr.id),
    'lesson_count', (select count(*) from public.lessons le where le.course_id = cr.id),
    'question_count', (select count(*) from public.questions qu where qu.course_id = cr.id),
    'result_count', (select count(*) from public.results re where re.course_id = cr.id),
    'snapshot', pg_catalog.md5(pg_catalog.concat_ws(
      '|', cr.id::text, cr.title, cr.teacher_id::text, tr.name,
      coalesce((
        select pg_catalog.string_agg(en.user_id::text, ',' order by en.user_id::text)
        from public.enrollments en where en.course_id = cr.id
      ), '')
    ))
  )
  into v_preview
  from public.courses cr
  join public.teachers tr on tr.id = cr.teacher_id
  where cr.id = p_course_id;

  if v_preview is null then
    raise exception 'course not found';
  end if;

  return v_preview;
end;
$$;

create or replace function public.admin_directory(
  p_limit integer default 50,
  p_offset integer default 0,
  p_search text default ''
)
returns table (
  full_name text,
  phone_masked text,
  father_phone_masked text,
  role text,
  stage text,
  gov text,
  last_sign_in_at timestamptz,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  return query
  select
    pr.full_name,
    case when coalesce(pr.phone, '') = '' then 'غير متاح'
         else pg_catalog.left(pr.phone, 3) || '•••••' || pg_catalog.right(pr.phone, 3) end,
    case when coalesce(pr.father_phone, '') = '' then 'غير متاح'
         else pg_catalog.left(pr.father_phone, 3) || '•••••' || pg_catalog.right(pr.father_phone, 3) end,
    pr.role,
    pr.stage,
    pr.gov,
    au.last_sign_in_at,
    pg_catalog.count(*) over()
  from public.profiles pr
  left join auth.users au on au.id = pr.id
  where coalesce(p_search, '') = '' or pr.full_name ilike '%' || p_search || '%'
  order by pr.full_name, pr.id
  limit greatest(1, least(coalesce(p_limit, 50), 100))
  offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_delete_course(
  p_course_id bigint,
  p_teacher_confirmation text,
  p_snapshot text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_title text;
  v_stage text;
  v_teacher_id bigint;
  v_teacher_name text;
  v_snapshot text;
  v_video_paths text[];
  v_student_count bigint;
  v_lesson_count bigint;
  v_question_count bigint;
  v_result_count bigint;
begin
  if not public.is_admin() then
    raise exception 'admin only';
  end if;

  select cr.title, cr.stage, cr.teacher_id, tr.name
  into v_title, v_stage, v_teacher_id, v_teacher_name
  from public.courses cr
  join public.teachers tr on tr.id = cr.teacher_id
  where cr.id = p_course_id
  for update of cr, tr;

  if not found then
    raise exception 'course not found';
  end if;

  if pg_catalog.lower(pg_catalog.btrim(coalesce(p_teacher_confirmation, '')))
     <> pg_catalog.lower(pg_catalog.btrim(v_teacher_name)) then
    raise exception 'teacher name confirmation does not match';
  end if;

  select pg_catalog.md5(pg_catalog.concat_ws(
    '|', p_course_id::text, v_title, v_teacher_id::text, v_teacher_name,
    coalesce((
      select pg_catalog.string_agg(en.user_id::text, ',' order by en.user_id::text)
      from public.enrollments en where en.course_id = p_course_id
    ), '')
  ))
  into v_snapshot;

  if v_snapshot is distinct from p_snapshot then
    raise exception 'course roster changed; reopen the confirmation';
  end if;

  select coalesce(
    pg_catalog.array_agg(le.video_path) filter (where le.video_path is not null and le.video_path <> ''),
    array[]::text[]
  )
  into v_video_paths
  from public.lessons le
  where le.course_id = p_course_id;

  select count(*) into v_student_count from public.enrollments en where en.course_id = p_course_id;
  select count(*) into v_lesson_count from public.lessons le where le.course_id = p_course_id;
  select count(*) into v_question_count from public.questions qu where qu.course_id = p_course_id;
  select count(*) into v_result_count from public.results re where re.course_id = p_course_id;

  delete from public.courses where id = p_course_id;

  insert into midad_private.admin_audit(actor_id, action, entity_type, entity_id, details)
  values (
    auth.uid(),
    'course_deleted',
    'course',
    p_course_id::text,
    jsonb_build_object(
      'title', v_title,
      'stage', v_stage,
      'teacher_name', v_teacher_name,
      'student_count', v_student_count,
      'lesson_count', v_lesson_count,
      'question_count', v_question_count,
      'result_count', v_result_count
    )
  );

  return jsonb_build_object(
    'deleted', true,
    'video_paths', to_jsonb(v_video_paths),
    'student_count', v_student_count,
    'lesson_count', v_lesson_count,
    'question_count', v_question_count,
    'result_count', v_result_count
  );
end;
$$;

revoke all on function public.admin_course_delete_preview(bigint) from public, anon, authenticated;
grant execute on function public.admin_course_delete_preview(bigint) to authenticated;

revoke all on function public.admin_directory(integer, integer, text) from public, anon, authenticated;
grant execute on function public.admin_directory(integer, integer, text) to authenticated;

revoke all on function public.admin_delete_course(bigint, text, text) from public, anon, authenticated;
grant execute on function public.admin_delete_course(bigint, text, text) to authenticated;
