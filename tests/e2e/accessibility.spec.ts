import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { signIn } from "./helpers";

// The quality gate from docs/design-guidelines.md: no WCAG A/AA or best-practice failures on any main page.
const TAGS = ["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa", "best-practice"];

async function audit(page: Page, path: string) {
  await page.goto(path);
  // Wait for streamed sections to replace their skeletons, so the audit sees the real page.
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  await check(page, path);
}

async function check(page: Page, what: string) {
  // Measure colours at rest: no hover left over from the last click, no fade half done.
  await page.mouse.move(0, 0);
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== "running" || a.effect?.getTiming().iterations === Infinity),
  );
  const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  const report = violations.map((v) => `${v.id} (${v.impact}): ${v.help}\n  ${v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join("\n  ")}`);
  expect(report, `Accessibility problems on ${what}`).toEqual([]);
}

async function firstEventPath(page: Page) {
  await page.goto("/board");
  const href = await page.getByRole("article").first().getByRole("link").first().getAttribute("href");
  expect(href).toMatch(/^\/events\//);
  return href!;
}

test("public pages have no accessibility problems", async ({ page }) => {
  const event = await firstEventPath(page);
  for (const path of ["/", "/board", "/calendar", "/login", "/request", event]) await audit(page, path);
});

test("staff pages have no accessibility problems", async ({ page }) => {
  await signIn(page, "Grace S.");
  const event = await firstEventPath(page);
  for (const path of ["/", "/board", "/calendar", "/needs-assignment", "/reports", "/me", "/admin", event]) await audit(page, path);

  // The notifications list, open.
  await page.getByRole("button", { name: /^Notifications/ }).click();
  await expect(page.getByRole("dialog", { name: "Notifications" })).toBeVisible();
  await expect(page.locator("[aria-busy=true]")).toHaveCount(0);
  await check(page, "the notifications list");
});
