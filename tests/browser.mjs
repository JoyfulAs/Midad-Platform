import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
import assert from "node:assert/strict";

const html = readFileSync("index.html");
const logo = readFileSync("logo.svg");
const server = createServer((req, res) => {
  if (req.url === "/" || req.url === "/index.html") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    res.end(html);
  } else if (req.url === "/logo.svg") {
    res.writeHead(200, { "content-type": "image/svg+xml" });
    res.end(logo);
  } else {
    res.writeHead(404);
    res.end("not found");
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const address = server.address();
const baseUrl = "http://127.0.0.1:" + address.port;
const supabaseOrigin = "https://ckmduzjyuzhdfmdkijea.supabase.co";
let courseDeleted = false, pendingGraded = false;
const rpcCalls = [];
const lectures = [{ id: 501, course_id: 31, title: "Lecture One", position: 1 }];
const assessments = [
  { id: 601, course_id: 31, lecture_id: 501, kind: "hw", title: "Homework One", position: 1 },
  { id: 602, course_id: 31, lecture_id: 501, kind: "exam", title: "Exam One", position: 1, exam_minutes: 20, exam_opens: null, exam_closes: null }
];

const teacher = { id: 9, user_id: "teacher-uuid", name: "Teacher Demo", bio: "Teacher bio" };
const course = { id: 31, teacher_id: 9, title: "Math Basics", description: "Practice course", stage: "أولى ثانوي", price: 0 };
const adminProfile = { id: "admin-uuid", full_name: "Admin Demo", phone: "01111111111", father_phone: null, role: "admin", is_head: true, stage: null, gov: null };
const teacherProfile = { id: "teacher-uuid", full_name: "Teacher Demo", phone: "01222222222", father_phone: null, role: "teacher", is_head: false, stage: null, gov: null };
const studentProfile = { id: "student-uuid", full_name: "Student Demo", phone: "01133333333", father_phone: "01244444444", role: "student", is_head: false, stage: "أولى ثانوي", gov: "الغربية" };

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    localStorage.removeItem("almagic_auth");
    window.__alerts = [];
    window.alert = (message) => window.__alerts.push(String(message));
  });
  await context.route("https://fonts.googleapis.com/**", (route) => route.abort());
  await context.route("https://fonts.gstatic.com/**", (route) => route.abort());
  await context.route(supabaseOrigin + "/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const path = url.pathname;
    const method = request.method();
    const headers = {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "apikey,authorization,content-type,prefer,x-client-info",
      "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS"
    };
    const reply = (body, status = 200) => route.fulfill({
      status,
      headers,
      contentType: "application/json",
      body: JSON.stringify(body)
    });
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers });
    if (path === "/rest/v1/rpc/course_counts") return reply({ lessons: 2, hw: 1, exam: 1 });
    if (path === "/rest/v1/rpc/get_assessment_questions") return reply([]);
    if (path === "/rest/v1/rpc/assessment_state") return reply({ state: "ready", remaining: null, minutes: 20, opens: null, closes: null });
    if (path === "/rest/v1/rpc/create_lecture") {
      const lecture = { id: 502, course_id: 31, title: request.postDataJSON().p_title, position: 2 };
      lectures.push(lecture); return reply(lecture);
    }
    if (path === "/rest/v1/rpc/create_assessment") {
      const body = request.postDataJSON();
      const assessment = { id: assessments.length + 603, course_id: 31, lecture_id: body.p_lecture_id, kind: body.p_kind, title: body.p_title, position: 1 };
      assessments.push(assessment); return reply(assessment);
    }
    if (path === "/rest/v1/rpc/pending_essays") return reply(pendingGraded ? [] : [{
      result_id: 77, full_name: "Student Demo", kind: "hw",
      details: [{ q: "Explain your answer", essay: true, max: 2, chosen: "Because it follows the rule.", mark: null }]
    }]);
    if (path === "/rest/v1/rpc/grade_written_answer") {
      const body = request.postDataJSON(); rpcCalls.push({ name: "grade_written_answer", body }); pendingGraded = true;
      return reply({ result_id: body.p_result_id, score: body.p_mark, total: 2, mark: body.p_mark, feedback: body.p_feedback });
    }
    if (path === "/rest/v1/rpc/exam_state") return reply({ state: "ready", remaining: null, minutes: 30, opens: null, closes: null });
    if (path === "/rest/v1/rpc/get_questions") return reply([]);
    if (path === "/rest/v1/rpc/admin_dashboard_summary") return reply({ accounts: 2, students: 1, teachers: 1, enrollments: 1, used_codes: 0, total_codes: 0 });
    if (path === "/rest/v1/rpc/admin_directory") return reply([{
      full_name: "Student Demo",
      phone_masked: "011•••••123",
      father_phone_masked: "012•••••456",
      role: "student",
      stage: "أولى ثانوي",
      gov: "الغربية",
      last_sign_in_at: "2026-12-25T11:00:00Z",
      total_count: 1
    }]);
    if (path === "/rest/v1/rpc/admin_course_delete_preview") return reply({
      course_id: 31,
      title: "Math Basics",
      stage: "أولى ثانوي",
      teacher_name: "Teacher Demo",
      students: [{ name: "Student Demo" }],
      student_count: 1,
      lesson_count: 2,
      question_count: 4,
      result_count: 1,
      snapshot: "0123456789abcdef0123456789abcdef"
    });
    if (path === "/rest/v1/rpc/admin_delete_course") {
      rpcCalls.push({ name: "admin_delete_course", body: request.postDataJSON() });
      courseDeleted = true;
      return reply({ deleted: true, video_paths: [], student_count: 1, lesson_count: 2, question_count: 4, result_count: 1 });
    }
    if (path.startsWith("/rest/v1/rpc/")) {
      rpcCalls.push({ name: path.split("/").pop(), body: request.postDataJSON() });
      return reply([]);
    }
    if (path === "/rest/v1/teachers") return reply([teacher]);
    if (path === "/rest/v1/courses") return reply(courseDeleted ? [] : [course]);
    if (path === "/rest/v1/enrollments") return reply(url.searchParams.get("user_id") === "eq.student-uuid" ? [{ course_id: 31 }] : []);
    if (path === "/rest/v1/progress") return reply(url.searchParams.get("user_id") === "eq.student-uuid" ? [{ lesson_id: 101 }] : []);
    if (path === "/rest/v1/results") return reply(url.searchParams.get("user_id") === "eq.student-uuid" ? [{ id: 7, course_id: 31, assessment_id: 601, kind: "hw", score: 5, total: 5 }] : []);
    if (path === "/rest/v1/lectures") return reply(lectures.filter((x) => url.searchParams.get("course_id") === "eq." + x.course_id));
    if (path === "/rest/v1/assessments") return reply(assessments.filter((x) => { const courseFilter = url.searchParams.get("course_id") || ""; const lectureFilter = url.searchParams.get("lecture_id") || ""; const idFilter = url.searchParams.get("id") || ""; return idFilter === "eq." + x.id || courseFilter === "eq." + x.course_id || courseFilter.includes(String(x.course_id)) || lectureFilter === "eq." + x.lecture_id; }));
    if (path === "/rest/v1/questions") return reply([]);
    if (path === "/rest/v1/lessons") return reply([{ id: 101, course_id: 31, lecture_id: 501, title: "Lesson One", position: 1, url: "", video_path: null }, { id: 102, course_id: 31, lecture_id: 501, title: "Lesson Two", position: 2, url: "", video_path: null }]);
    if (path === "/rest/v1/posts" || path === "/rest/v1/outlets" || path === "/rest/v1/announcements" || path === "/rest/v1/join_requests") return reply([]);
    if (path === "/rest/v1/profiles") {
      const id = url.searchParams.get("id");
      const role = url.searchParams.get("role");
      if (id === "eq.admin-uuid") return reply([adminProfile]);
      if (id === "eq.teacher-uuid") return reply([teacherProfile]);
      if (id === "eq.student-uuid") return reply([studentProfile]);
      if (role === "eq.admin") return reply([adminProfile]);
      if (role === "eq.student") return reply([{ id: "student-uuid" }]);
      return reply([adminProfile, teacherProfile]);
    }
    return reply([]);
  });

  await page.goto(baseUrl);
  await page.waitForSelector("#chips");
  assert.equal(await page.locator("#courseList .grade").count(), 1, "all available courses should display by default");
  assert.match(await page.locator("#courseList").innerText(), /Math Basics/, "course category should show available course cards");
  assert.equal(await page.locator("#chips .chip.on").innerText(), "أولى ثانوي", "student's registered year should be selected by default");
  page.on("dialog", dialog => dialog.accept());
  await page.locator("#chips button").filter({hasText:"تانية ثانوي"}).click();
  assert.equal(await page.locator("#chips .chip.on").innerText(), "تانية ثانوي", "changing category should confirm and then switch the selected year");
  assert.equal(await page.locator("#courseList .grade").count(), 0, "selected year should show only courses in that year");
  await page.locator("#themeBtn").click();
  assert.equal(await page.locator("body").getAttribute("data-theme"), "dark", "dark mode should switch on");
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem("almagic_theme"))), "dark", "dark mode should persist");
  const widthCheck = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  assert.ok(widthCheck, "mobile homepage should not overflow horizontally");
  await page.reload();
  assert.equal(await page.locator("body").getAttribute("data-theme"), "dark", "dark mode should survive reload");

  const studentPage = await context.newPage();
  await studentPage.addInitScript(() => {
    localStorage.setItem("almagic_auth", JSON.stringify({ access: "mock-student", refresh: "mock-refresh", id: "student-uuid" }));
    localStorage.setItem("almagic_last-course:student-uuid", JSON.stringify(31));
    window.__alerts = [];
    window.alert = (message) => window.__alerts.push(String(message));
  });
  await studentPage.goto(baseUrl);
  await studentPage.waitForFunction(() => document.getElementById("myCoursesBtn") && !document.getElementById("myCoursesBtn").hidden);
  assert.equal(await studentPage.locator("#myCoursesBtn").isHidden(), false, "students should have direct My Courses navigation");
  await studentPage.locator("#myCoursesBtn").click();
  await studentPage.waitForSelector("#studentModal.student-workspace:not([hidden])");
  assert.equal(await studentPage.locator("#studentModal").evaluate((el) => el.classList.contains("modal")), false, "student area must not be a modal");
  assert.equal(await studentPage.locator("#myCourses .student-course-card").count(), 1, "My courses should list enrolled courses only");
  assert.match(await studentPage.locator("#continueCard").innerText(), /Math Basics/, "Continue should target the last or first enrolled course");
  await studentPage.locator("#tabProgress").click();
  const progressText = await studentPage.locator("#progressSummary").innerText();
  assert.match(progressText, /1\/2/, "lesson progress should show completed lessons over total lessons");
  assert.match(progressText, /1\/1/, "submitted homework should count as completed");
  assert.match(progressText, /0\/1/, "unattempted exams should remain incomplete");
  await studentPage.locator("#tabCourses").click();
  await studentPage.locator("#continueCard button").click();
  await studentPage.waitForSelector("#lessonArea:not([hidden]) .student-back");
  assert.match(await studentPage.locator("#lessonArea").innerText(), /Math Basics/, "opening a course should navigate to a full course page");
  assert.match(await studentPage.locator("#lessonArea").innerText(), /Lecture One/, "course pages should group content under lectures");
  assert.match(await studentPage.locator("#lessonArea").innerText(), /Homework One/, "lecture homework should be visible inside the course");
  assert.match(await studentPage.locator("#lessonArea").innerText(), /Exam One/, "lecture exams should be visible inside the course");
  await studentPage.locator('#lessonArea button:has-text("فتح الامتحان")').click();
  await studentPage.waitForFunction(() => document.getElementById("lessonArea").innerText.includes("ابدأ الامتحان"));
  await studentPage.locator("#lessonArea .student-back").click();
  assert.equal(await studentPage.locator("#myCoursesPane").isHidden(), true, "course page should replace the course list");
  await studentPage.locator("#lessonArea .student-back").click();
  assert.equal(await studentPage.locator("#myCoursesPane").isHidden(), false, "back should return to My courses");

  const adminPage = await context.newPage();
  await adminPage.addInitScript(() => {
    localStorage.setItem("almagic_auth", JSON.stringify({ access: "mock-admin", refresh: "mock-refresh", id: "admin-uuid" }));
    window.__alerts = [];
    window.alert = (message) => window.__alerts.push(String(message));
  });
  await adminPage.route("https://api.github.com/repos/JoyfulAs/Midad-Platform/actions/workflows/deploy-pages.yml/runs?branch=main&per_page=1", route => route.fulfill({status:200,contentType:"application/json",body:JSON.stringify({workflow_runs:[{status:"completed",conclusion:"success",head_sha:"abcdef0123456789",updated_at:"2026-12-25T12:00:00Z",html_url:"https://github.com/JoyfulAs/Midad-Platform/actions/runs/123"}]})}));
  await adminPage.goto(baseUrl);
  await adminPage.waitForFunction(() => {
    const button = document.getElementById("adminBtn");
    return button && !button.hidden;
  });
  await adminPage.locator("#adminBtn").click();
  await adminPage.waitForSelector("#teacherModal:not([hidden])");
  await adminPage.waitForFunction(() => document.getElementById("deployState")?.innerText.includes("ناجح"));
  assert.equal(await adminPage.locator("#appVersion").innerText(), "1.0.1", "admin dashboard should display app version");
  assert.match(await adminPage.locator("#deployState").innerText(), /Commit abcdef0/, "admin dashboard should show deployed commit");
  await adminPage.locator('#panelNav button[data-view="usersView"]').click();
  await adminPage.waitForSelector("#directoryList .directory-row");
  const directoryText = await adminPage.locator("#directoryList").innerText();
  assert.match(directoryText, /011•••••123/, "directory should show masked account phone");
  assert.match(directoryText, /012•••••456/, "directory should show masked guardian phone");
  assert.doesNotMatch(directoryText, /01111111111|01222222222/, "directory must not show full phone numbers");

  await adminPage.locator("#teacherModal .menu-btn").click();
  await adminPage.locator('#panelNav button[data-view="coursesView"]').click();
  await adminPage.locator("#adminCourses button").first().click();
  await adminPage.waitForSelector("#contentModal:not([hidden])");
  await adminPage.waitForFunction(() => document.getElementById("lectureAdminList").innerText.includes("Lecture One"));
  assert.match(await adminPage.locator("#lectureAdminList").innerText(), /Lecture One/, "course manager should show its default lecture");
  await adminPage.locator("#lectureNewTitle").fill("Lecture Two");
  await adminPage.locator('#contentModal button:has-text("إضافة محاضرة")').click();
  await adminPage.waitForFunction(() => document.getElementById("lectureAdminList").innerText.includes("Lecture Two"));
  assert.match(await adminPage.locator("#lectureAdminList").innerText(), /Lecture Two/, "teachers/admins should add lectures");
  await adminPage.locator("#assessmentTitle").fill("Homework Two");
  await adminPage.locator("#homeworkAddBtn").click();
  await adminPage.waitForFunction(() => document.getElementById("homeworkAddBtn").hidden);
  assert.equal(await adminPage.locator("#homeworkAddBtn").isHidden(), true, "a lecture must not allow a second homework");
  await adminPage.locator("#assessmentTitle").fill("Exam Two");
  await adminPage.locator('#contentModal button:has-text("امتحان جديد")').click();
  await adminPage.waitForFunction(() => [...document.querySelectorAll("#assessmentPick option")].some((x) => x.textContent.includes("Exam Two")));
  assert.equal(assessments.filter((x) => x.lecture_id === 502 && x.kind === "exam").length, 1, "lectures should support multiple exam assessments");
  await adminPage.locator("#contentModal .close").click();
  await adminPage.locator("#teacherModal .menu-btn").click();
  await adminPage.locator('#panelNav button[data-view="essaysView"]').click();
  await adminPage.waitForSelector("#essayAll .ruler");
  await adminPage.locator("#gm77_0 .rt[data-v='1.5']").click();
  await adminPage.locator("#feedback_gm77_0").fill("Clear explanation.");
  await adminPage.locator("#essayAll button.confirm").click();
  await adminPage.waitForFunction(() => document.getElementById("essayAll").innerText.includes("مفيش إجابات"));
  const gradeCall = rpcCalls.find((call) => call.name === "grade_written_answer");
  assert.equal(gradeCall?.body.p_mark, 1.5, "written grading should submit the selected half-point mark");
  assert.equal(gradeCall?.body.p_feedback, "Clear explanation.", "written grading should save teacher feedback");
  await adminPage.locator("#teacherModal .menu-btn").click();
  await adminPage.locator('#panelNav button[data-view="coursesView"]').click();
  await adminPage.locator("#adminCourses button.danger-btn").click();
  await adminPage.waitForSelector("#deleteCourseModal:not([hidden])");
  await adminPage.locator("#deleteStep1 button.primary").click();
  await adminPage.waitForFunction(() => !document.getElementById("deleteStep2").hidden);
  const warningText = await adminPage.locator("#deleteStep2").innerText();
  assert.match(warningText, /Teacher Demo/, "deletion warning should name the teacher");
  assert.match(warningText, /Student Demo/, "deletion warning should list enrolled students");
  await adminPage.locator('#deleteStep2 button.danger-btn').click();
  await adminPage.locator("#deleteTeacherInput").fill("Wrong Name");
  assert.equal(await adminPage.locator("#deleteFinalBtn").isDisabled(), true, "wrong teacher name must not enable deletion");
  await adminPage.locator("#deleteTeacherInput").fill("Teacher Demo");
  assert.equal(await adminPage.locator("#deleteFinalBtn").isDisabled(), false, "correct teacher name should enable final confirmation");
  await adminPage.locator("#deleteFinalBtn").click();
  await adminPage.waitForFunction(() => document.getElementById("deleteCourseModal").hidden);
  assert.equal(courseDeleted, true, "final confirmation should call the database deletion RPC");
  assert.ok(rpcCalls.some((call) => call.name === "admin_delete_course" && call.body.p_snapshot === "0123456789abcdef0123456789abcdef"), "deletion RPC should include the preview snapshot");
  assert.ok((await adminPage.locator("#adminCourses").innerText()).includes("لا توجد كورسات."), "deleted course should disappear from the admin list");

  const teacherPage = await context.newPage();
  await teacherPage.addInitScript(() => {
    localStorage.setItem("almagic_auth", JSON.stringify({ access: "mock-teacher", refresh: "mock-refresh", id: "teacher-uuid" }));
    window.__alerts = [];
    window.alert = (message) => window.__alerts.push(String(message));
  });
  await teacherPage.goto(baseUrl);
  await teacherPage.waitForFunction(() => {
    const button = document.getElementById("adminBtn");
    return button && !button.hidden;
  });
  await teacherPage.locator("#adminBtn").click();
  await teacherPage.waitForSelector("#teacherModal:not([hidden])");
  assert.equal(await teacherPage.locator('#panelNav button[data-view="usersView"]').isHidden(), true, "teachers must not see the account directory");
  assert.equal(await teacherPage.locator('#panelNav button[data-view="newCourseView"]').isHidden(), true, "teachers must not see admin-only course creation");

  console.log("Browser smoke tests passed: mobile layout, year/teacher course selection, dark-mode persistence, masked admin directory, staged course deletion, and teacher/admin separation.");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
