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
let courseDeleted = false;
const rpcCalls = [];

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
    if (path === "/rest/v1/results") return reply(url.searchParams.get("user_id") === "eq.student-uuid" ? [{ id: 7, course_id: 31, kind: "hw", score: 5, total: 5 }] : []);
    if (path === "/rest/v1/lessons") return reply([{ id: 101, course_id: 31, title: "Lesson One", position: 1, url: "", video_path: null }, { id: 102, course_id: 31, title: "Lesson Two", position: 2, url: "", video_path: null }]);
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
  await page.waitForSelector("#courseList .grade");
  await page.locator("#search").fill("Math");
  assert.equal(await page.locator("#courseList .grade").count(), 1, "course search should find a matching course");
  await page.locator("#search").fill("no-such-course");
  assert.equal(await page.locator("#courseList .grade").count(), 0, "course search should show no matches");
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
  await studentPage.waitForSelector("#courseList .grade");
  await studentPage.locator("#accountBtn").click();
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
  assert.equal(await studentPage.locator("#myCoursesPane").isHidden(), true, "course page should replace the course list");
  await studentPage.locator("#lessonArea .student-back").click();
  assert.equal(await studentPage.locator("#myCoursesPane").isHidden(), false, "back should return to My courses");

  const adminPage = await context.newPage();
  await adminPage.addInitScript(() => {
    localStorage.setItem("almagic_auth", JSON.stringify({ access: "mock-admin", refresh: "mock-refresh", id: "admin-uuid" }));
    window.__alerts = [];
    window.alert = (message) => window.__alerts.push(String(message));
  });
  await adminPage.goto(baseUrl);
  await adminPage.waitForFunction(() => {
    const button = document.getElementById("adminBtn");
    return button && !button.hidden;
  });
  await adminPage.locator("#adminBtn").click();
  await adminPage.waitForSelector("#teacherModal:not([hidden])");
  await adminPage.locator('#panelNav button[data-view="usersView"]').click();
  await adminPage.waitForSelector("#directoryList .directory-row");
  const directoryText = await adminPage.locator("#directoryList").innerText();
  assert.match(directoryText, /011•••••123/, "directory should show masked account phone");
  assert.match(directoryText, /012•••••456/, "directory should show masked guardian phone");
  assert.doesNotMatch(directoryText, /01111111111|01222222222/, "directory must not show full phone numbers");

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

  console.log("Browser smoke tests passed: mobile layout, search, dark-mode persistence, masked admin directory, staged course deletion, and teacher/admin separation.");
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
