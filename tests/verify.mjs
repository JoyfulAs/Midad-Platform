import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

const html = readFileSync("index.html", "utf8");
const migration = readFileSync("supabase/migrations/20261225123000_admin_tools_and_course_deletion.sql", "utf8");
const learningMigration = readFileSync("supabase/migrations/20261225131500_course_lectures_assessments_and_written_grading.sql", "utf8");

assert.match(html, /<meta name="viewport"/, "mobile viewport is required");
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)]
  .map((match) => match[1])
  .filter((source) => source.trim());
assert.ok(scripts.length >= 1, "the application script must exist");
scripts.forEach((source) => new Function(source));

const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
assert.equal(new Set(ids).size, ids.length, "HTML IDs must be unique");

for (const id of ["usersView", "directoryList", "deleteCourseModal", "deleteStep1", "deleteStep2", "deleteStep3", "deleteFinalBtn"]) {
  assert.ok(ids.includes(id), "missing required UI element: " + id);
}
assert.match(html, /data-view="usersView"[^>]*class="adminOnly"|class="adminOnly"[^>]*data-view="usersView"/, "account directory navigation must be admin-only");
assert.match(html, /startDeleteCourse\(\$\{c\.id\}\)/, "course deletion must start with the staged flow");
assert.match(html, /rpc\('admin_course_delete_preview'/, "deletion must load a server-side preview");
assert.match(html, /rpc\('admin_delete_course'/, "deletion must run through the guarded database function");
assert.doesNotMatch(html, /del\('courses'/, "the UI must not directly delete course rows");
assert.match(html, /rpc\('admin_directory'/, "directory data must come from the masked database function");
assert.match(html, /phone_masked/, "the directory must render masked phone numbers");
assert.match(html, /father_phone_masked/, "the directory must render masked guardian numbers");
assert.match(html, /class="student-workspace"/, "student area must be a full-page workspace, not a modal");
for (const id of ["tabCourses", "tabProgress", "continueCard", "myCourses", "progressSummary", "progressCourses", "myCoursesBtn", "lectureAdminList", "activeLectureHeading", "assessmentPick", "assessmentTitle"]) assert.ok(ids.includes(id), "missing student or lecture feature: " + id);
assert.match(html, /store\.set\('last-course:'/,"last studied course should be saved for Continue");
assert.match(html, /myAssessments\.filter\(a=>a\.kind==='exam'\)/, "progress should count individual lecture exams");
assert.match(html, /rpc\('create_lecture'/, "teachers must be able to add lectures");
assert.match(html, /rpc\('create_assessment'/, "teachers must be able to add lecture assessments");
assert.match(html, /rpc\('submit_assessment'/, "students must submit a specific lecture assessment");
assert.match(html, /rpc\('grade_written_answer'/, "written grading must save marks and feedback");
assert.match(html, /const APP_VERSION='1\.0\.1'/, "admin build version must be set");
assert.match(html, /id="deploymentInfo"/, "admin dashboard must show deployment status");
assert.match(html, /actions\/workflows\/deploy-pages\.yml\/runs\?branch=main&per_page=1/, "deployment status must read latest Pages workflow run");
assert.match(html, /run\.head_sha\.slice\(0,7\)/, "deployment status must identify the deployed commit");
assert.doesNotMatch(html, /id="search"/, "course discovery should not use a search box");
assert.match(html, /id="yearPicker"/, "students must select school year first");
assert.match(html, /id="teacherPicker"/, "students must then select a teacher");

for (const name of ["admin_dashboard_summary", "admin_course_delete_preview", "admin_directory", "admin_delete_course"]) {
  assert.ok(migration.includes("function public." + name), "missing database function " + name);
}
assert.match(migration, /if not public\.is_admin\(\) then[\s\S]*?raise exception 'admin only'/, "admin RPCs must enforce authorization");
assert.match(migration, /revoke all on function public\.admin_delete_course[\s\S]*?from public, anon, authenticated/, "course deletion must not be executable by anonymous users");
assert.match(migration, /•••••/, "phone values must be masked in SQL");
for (const name of ["create_lecture", "create_assessment", "get_assessment_questions", "assessment_state", "start_assessment", "submit_assessment", "grade_written_answer"]) {
  assert.ok(learningMigration.includes("function public." + name), "missing learning function " + name);
}
assert.match(learningMigration, /assessments_one_homework_per_lecture/, "each lecture must have at most one homework");
assert.match(learningMigration, /courses_create_default_lecture/, "new courses must receive a default lecture");
assert.match(learningMigration, /foreign key \(assessment_id, course_id, kind\)/, "assessment questions must be linked to the correct course and type");

function luminance(hex) {
  const channels = hex.match(/[0-9a-f]{2}/gi).map((v) => parseInt(v, 16) / 255).map((v) => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}
function contrast(a, b) {
  const values = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (values[0] + 0.05) / (values[1] + 0.05);
}
assert.ok(contrast("#f1f5f9", "#050b13") >= 7, "dark-mode primary text should have strong contrast");
assert.ok(contrast("#a9b8c7", "#050b13") >= 4.5, "dark-mode muted text should remain readable");
assert.ok(contrast("#d9a96f", "#050b13") >= 4.5, "dark-mode accent should remain readable");
assert.ok(contrast("#122438", "#dce8f1") >= 4.5, "dark-mode primary buttons should remain readable");

console.log("Midad checks passed: " + scripts.length + " scripts parsed, " + ids.length + " unique IDs, admin privacy/deletion checks, and dark-mode contrast.");
