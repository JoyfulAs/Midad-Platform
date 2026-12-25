-- Do not reveal timed exam questions until the server-side start record makes the attempt open.
create or replace function public.get_assessment_questions(p_assessment_id bigint)
returns table(id bigint,q text,options text[],points integer)
language plpgsql stable security definer set search_path=''
as $$
declare v public.assessments;
begin
  select * into v from public.assessments where id=p_assessment_id;
  if v.id is null or not public.has_course(v.course_id) then raise exception 'not allowed'; end if;
  if v.kind='exam' and not public.manages(v.course_id)
     and public.assessment_state(v.id)->>'state' <> 'open' then
    return;
  end if;
  return query select qu.id,qu.q,qu.options,qu.points
    from public.questions qu where qu.assessment_id=p_assessment_id order by qu.id;
end;
$$;