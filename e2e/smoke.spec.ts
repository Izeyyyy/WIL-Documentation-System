import { execFileSync } from "node:child_process";
import { test, expect, type Page, type BrowserContext } from "@playwright/test";

// Real Supabase sessions for the E2E test profiles (see scripts/dev-session.mjs).
function signIn(context: BrowserContext, role: "admin" | "staff" | "viewer") {
  const header = execFileSync("node", ["--env-file=.env.local", "scripts/dev-session.mjs", `e2e-${role}@example.com`, role]).toString();
  const url = new URL(process.env.E2E_BASE_URL ?? "http://localhost:3001");
  return context.addCookies(
    header.split("; ").map((pair) => {
      const i = pair.indexOf("=");
      return { name: pair.slice(0, i), value: pair.slice(i + 1), domain: url.hostname, path: "/" };
    })
  );
}

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && !/drive\.google|docs\.google|preview/i.test(m.text()) && errors.push(m.text()));
  return errors;
}

const nav = (page: Page, label: string) => page.getByRole("navigation", { name: "Main" }).getByText(label, { exact: true }).click();

test("viewer: search and open a document, but no review counts, Sync Now or editing", async ({ page, context }) => {
  await signIn(context, "viewer");
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page.getByText("Total documents")).toBeVisible();
  await expect(page.getByText("Needs classification")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Sync Now/ })).toHaveCount(0);
  await expect(page.getByText("Review New Documents")).toHaveCount(0);

  await nav(page, "Masterlist");
  await expect(page.getByRole("button", { name: "Export CSV" })).toHaveCount(0);
  await page.getByLabel("Search", { exact: true }).fill("sprint");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page.getByRole("row").filter({ hasText: "WIL-" }).first().click();
  await expect(page.getByRole("heading", { name: "Document information" })).toBeVisible();
  await expect(page.locator('iframe[title="Document preview"]')).toBeVisible();
  await expect(page.getByRole("button", { name: "Edit" })).toHaveCount(0);
  await page.screenshot({ path: "test-results/viewer-document.png", fullPage: true });
  expect(errors).toEqual([]);
});

test("staff: dashboard, review queues, incomplete records, document edit, generate report", async ({ page, context }) => {
  await signIn(context, "staff");
  const errors = watchErrors(page);
  await page.goto("/");
  await expect(page.getByText("Needs classification")).toBeVisible();
  await expect(page.getByRole("button", { name: /Sync Now/ })).toBeVisible();
  await page.screenshot({ path: "test-results/staff-dashboard.png", fullPage: true });

  await page.getByRole("button", { name: /Needs classification/ }).click();
  await expect(page.getByRole("heading", { name: "Review New Documents" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Register document/ })).toBeVisible();
  await page.getByRole("tab", { name: /Provisional Codes/ }).click();
  await page.screenshot({ path: "test-results/staff-review.png", fullPage: true });

  await nav(page, "Incomplete Records");
  await expect(page.getByText("All registered records are complete.")).toBeVisible();

  await nav(page, "Masterlist");
  await expect(page.getByRole("button", { name: "Export CSV" })).toBeVisible();
  await page.getByRole("row").filter({ hasText: "WIL-ADM-A3" }).first().click();
  await expect(page.getByRole("heading", { name: "Document information" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Latest changes" }).getByText("Registered").first()).toBeVisible();
  await page.getByRole("button", { name: "Edit" }).click();
  await expect(page.getByRole("button", { name: "Save Changes" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();

  await nav(page, "Generate Report");
  await expect(page.getByText("Sample Event Accomplishment")).toBeVisible();
  await expect(page.getByText(/Missing inputs/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Generate report" })).toBeDisabled();
  await page.screenshot({ path: "test-results/staff-generate.png", fullPage: true });
  await expect(page.getByText("Report Templates")).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("admin: users, reference codes, drive connection, audit log, templates", async ({ page, context }) => {
  await signIn(context, "admin");
  const errors = watchErrors(page);
  await page.goto("/");

  await nav(page, "Users and Roles");
  await expect(page.getByText("e2e-viewer@example.com").first()).toBeVisible();
  await nav(page, "Reference Codes");
  await expect(page.getByRole("cell", { name: "Events and Program Reports" })).toBeVisible();
  await page.getByRole("tab", { name: "Classification rules" }).click();
  await expect(page.getByRole("cell", { name: "FOUND-U" })).toBeVisible();
  await nav(page, "Drive Connection");
  await expect(page.getByText("Connected", { exact: true })).toBeVisible();
  await expect(page.getByRole("region", { name: "Sync history" }).getByText(/Succeeded|Initial scan/).first()).toBeVisible();
  await page.screenshot({ path: "test-results/admin-drive.png", fullPage: true });
  await nav(page, "Audit Log");
  await page.getByLabel("Date range").selectOption("All time");
  const events = page.getByRole("region", { name: "Audit events" });
  await expect(events.getByText("SIGN_IN").first().or(events.getByText("UPDATE").first())).toBeVisible();
  // A combination that never occurs: sign-ins are logged against "auth", not "template_fields".
  await page.getByLabel("Action").selectOption("SIGN_IN");
  await page.getByLabel("Entity").selectOption("template_fields");
  await expect(events.getByText(/No events yet/)).toBeVisible();
  await nav(page, "Report Templates");
  await expect(page.getByText("Sample Event Accomplishment").first()).toBeVisible();
  await page.screenshot({ path: "test-results/admin-templates.png", fullPage: true });
  expect(errors).toEqual([]);
});
