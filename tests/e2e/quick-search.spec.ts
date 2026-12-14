import { expect, test } from "@playwright/test";

const TITLE = "Fisherfolk livelihood training"; // In the seed data.

test("quick search opens an event by part of its name, from the keyboard or the header button", async ({ page }) => {
  await page.goto("/calendar");
  await page.getByRole("button", { name: "Search events and pages" }).click();
  const box = page.getByRole("combobox", { name: "Search events and pages" });
  await expect(box).toBeFocused();
  await box.fill("fisherfolk");
  await expect(page.getByRole("option", { name: new RegExp(TITLE) })).toBeVisible();
  await box.press("Enter");
  await expect(page).toHaveURL(/\/events\//);
  // Opens in the drawer, named after the event.
  await expect(page.getByRole("dialog", { name: TITLE })).toBeVisible();
  await expect(page.getByTestId("event-status")).toBeVisible();
});

test("quick search lists the sections, and finds nothing for nonsense", async ({ page }) => {
  await page.goto("/");
  const box = page.getByRole("combobox", { name: "Search events and pages" });
  // The shortcut works once the page has hydrated; until then the key press does nothing, so try again.
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await expect(box).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(page.getByRole("option", { name: /Calendar/ })).toBeVisible();
  await box.fill("zzzz no such event");
  await expect(page.getByText("No events or pages match “zzzz no such event”.")).toBeVisible();
  await box.press("Escape");
  await expect(box).toHaveCount(0);
});
