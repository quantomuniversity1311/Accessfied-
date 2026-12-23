import { expect, test, type Page } from "@playwright/test";

// Fictional dev-seed accounts only (backend/src/main/java/.../dev/DevSeed.java).
const ADMIN = { id: "admin", password: "admin12345" };
const SHOTS = "../../docs/screenshots/admin";

async function login(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Username").fill(ADMIN.id);
  await page.getByLabel("Password", { exact: true }).fill(ADMIN.password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  return errors;
}

test("wrong password shows the generic error and no account hint", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Username").fill(ADMIN.id);
  await page.getByLabel("Password", { exact: true }).fill("not-the-password1");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("That ID and password don't match.")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/01-login-error.png` });
});

test("credentials are never stored in web storage; cookies are HttpOnly", async ({ page, context }) => {
  await login(page);
  const storage = await page.evaluate(() => ({ local: JSON.stringify(localStorage), session: JSON.stringify(sessionStorage) }));
  expect(storage.local).not.toMatch(/token|password|eyJ/i);
  expect(storage.session).not.toMatch(/token|password|eyJ/i);
  const cookies = await context.cookies();
  const access = cookies.find((c) => c.name === "qa_access");
  expect(access?.httpOnly).toBe(true);
  expect(access?.sameSite).toBe("Strict");
  expect(await page.evaluate(() => document.cookie)).not.toContain("qa_access");
});

test("a student account can't use the admin dashboard", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Username").fill("QU24-0187");
  await page.getByLabel("Password", { exact: true }).fill("student123");
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.getByText("This dashboard is for administrators.", { exact: false })).toBeVisible();
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("every admin screen loads without errors", async ({ page }) => {
  await login(page);
  // Track only after login: the login page's "am I signed in?" probe answers 401 by design.
  const errors = trackErrors(page);
  await expect(page.getByRole("heading", { name: "Today", exact: true })).toBeVisible();
  await expect(page.getByText("Granted scans", { exact: true })).toBeVisible();
  await expect(page.getByRole("table", { name: "Recent scans" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/02-dashboard.png`, fullPage: true });

  await page.getByRole("link", { name: "Students" }).first().click();
  await expect(page.getByRole("heading", { name: "Students" })).toBeVisible();
  // Search rather than rely on the first page: other runs (such as the load test) add students.
  const search = page.getByLabel("Search by name or student ID");
  await search.fill("QU2");
  await expect(page.getByRole("link", { name: "Aarav Sharma" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/03-students.png`, fullPage: true });

  await search.fill("00012");
  await expect(page.getByText("00012345")).toBeVisible();
  await expect(page.getByRole("link", { name: "Aarav Sharma" })).toHaveCount(0);
  await search.fill("Aarav");

  await page.getByRole("link", { name: "Aarav Sharma" }).click();
  await expect(page.getByRole("heading", { name: "Aarav Sharma" })).toBeVisible();
  await expect(page.getByRole("switch", { name: "Mess access" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("table", { name: "Recent scans for this student" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/04-student-detail.png`, fullPage: true });

  await page.getByRole("link", { name: "Services" }).first().click();
  await expect(page.getByRole("heading", { name: "Services" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/05-services.png`, fullPage: true });

  await page.getByRole("link", { name: "Mess", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mess schedule" })).toBeVisible();
  await expect(page.getByLabel("Week at a glance").first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/06-schedule.png`, fullPage: true });

  await page.getByRole("link", { name: "Staff" }).first().click();
  await expect(page.getByRole("link", { name: "Suresh Panwar" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/07-staff.png`, fullPage: true });

  await page.getByRole("link", { name: "Reports" }).first().click();
  await expect(page.getByRole("table", { name: "Scan decisions" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/08-reports.png`, fullPage: true });

  await page.getByRole("link", { name: "Audit log" }).first().click();
  await expect(page.getByRole("heading", { name: "Audit log" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/09-audit.png`, fullPage: true });

  await page.getByRole("link", { name: "Settings" }).first().click();
  await expect(page.getByText("Asia/Kolkata")).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/10-settings.png`, fullPage: true });

  expect(errors.filter((e) => !/Download the React DevTools/.test(e))).toEqual([]);
});

test("schedule validation blocks overlapping sessions before saving", async ({ page }) => {
  await login(page);
  await page.goto("/services");
  await page.getByRole("link", { name: "Transport", exact: true }).click();
  await expect(page.getByText(/No draft|Drafts don't affect scanning/).first()).toBeVisible();
  const start = page.getByRole("button", { name: /Start a draft|Create schedule/ });
  if (await start.isVisible()) await start.click();
  await page.getByRole("button", { name: "Add session" }).click();
  const names = page.getByLabel("Name");
  await names.last().fill("Overlap trip");
  await page.getByLabel("Opens").last().fill("07:30");
  await page.getByLabel("Closes").last().fill("08:30");
  await page.getByRole("button", { name: "Save draft" }).click();
  await expect(page.getByText(/overlap/i).first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/11-schedule-overlap.png`, fullPage: true });
});

test("adding a student shows the temporary password once and keeps leading zeros", async ({ page }) => {
  await login(page);
  await page.goto("/students");
  await page.getByRole("button", { name: "Add student" }).first().click();
  const id = `0${Date.now().toString().slice(-7)}`;
  await page.getByRole("dialog").getByLabel("Student ID").fill(id);
  await page.getByRole("dialog").getByLabel("Full name").fill("Test Fictional Person");
  await page.getByRole("dialog").getByRole("button", { name: "Add student" }).click();
  await expect(page.getByRole("dialog", { name: "Temporary password" })).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/12-credential.png` });
  await page.getByRole("button", { name: "I've handed it over" }).click();
  await expect(page.getByRole("heading", { name: "Test Fictional Person" })).toBeVisible();
  await expect(page.getByText(id).first()).toBeVisible();
});
