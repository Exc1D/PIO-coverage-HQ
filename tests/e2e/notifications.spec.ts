import { expect, test } from "@playwright/test";
import { createEvent, signIn, staffId } from "./helpers";

test("a writer hears about an assignment without reloading, and opening the bell clears it", async ({ browser, page }, testInfo) => {
  const title = `E2E notify ${testInfo.project.name} ${Date.now()}`;
  await createEvent(title, { status: "scheduled", photographer_id: await staffId("Rico M."), source: "provincial_government" });
  const writer = await staffId("Liza C.");

  // Liza has the app open.
  await signIn(page, "Liza C.");
  const bell = page.getByRole("button", { name: /^Notifications/ });
  await expect(bell).toBeVisible();

  // Meanwhile the head assigns her, in another browser.
  const head = await browser.newContext({ ...testInfo.project.use });
  const hp = await head.newPage();
  await signIn(hp, "Grace S.");
  await hp.goto("/needs-assignment");
  const card = hp.getByRole("listitem").filter({ has: hp.getByRole("link", { name: title, exact: true }) });
  await card.getByLabel("Writer, missing").selectOption(writer);
  await expect(hp.getByText("Liza C. assigned as writer")).toBeVisible();
  await head.close();

  // Her tab checks when it becomes visible (and every minute): a toast and a count on the bell.
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.locator("[data-sonner-toast]").filter({ hasText: title })).toContainText("Grace S. assigned you as writer");
  await expect(bell).toHaveAccessibleName(/^Notifications, \d+ new$/);

  // Opening the list clears the count; the item opens the event.
  await bell.click();
  const item = page.getByRole("link", { name: new RegExp(`New: Grace S\\. assigned you as writer ${title}`) });
  await expect(item).toBeVisible();
  await expect(bell).toHaveAccessibleName("Notifications");
  await item.click();
  // It opens in the side drawer, named after the event.
  await expect(page.getByRole("dialog", { name: title })).toBeVisible();
});
