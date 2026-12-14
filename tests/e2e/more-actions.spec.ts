import { expect, test } from "@playwright/test";
import { createEvent, signIn } from "./helpers";

// The rarely used actions live in the More actions menu by the event title.
// The menu item is gone once its dialog opens, so closing the dialog must put
// focus back on the menu button rather than dropping it on the page.

const unique = (label: string, projectName: string) => `E2E ${label} ${projectName} ${Date.now()}`;

test("the head moves an event back a step and cancels it from More actions", async ({ page }, testInfo) => {
  const title = unique("more actions", testInfo.project.name);
  const id = await createEvent(title, { status: "scheduled" });
  await signIn(page, "Grace S.");
  await page.goto(`/events/${id}`);
  const status = page.getByTestId("event-status");
  const more = page.getByRole("button", { name: "More actions" });
  await expect(status).toHaveAttribute("data-status", "scheduled");

  // Closing a dialog from the menu returns focus to the menu button, and the page stays usable.
  await more.click();
  await page.getByRole("menuitem", { name: "Move back a step" }).click();
  await expect(page.getByRole("dialog", { name: "Move back one step" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(more).toBeFocused();
  await page.getByRole("button", { name: "Edit details" }).click();
  const edit = page.getByRole("dialog", { name: "Edit event details" });
  await expect(edit).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(edit).toBeHidden();

  // Move back a step: needs a reason.
  await more.click();
  await page.getByRole("menuitem", { name: "Move back a step" }).click();
  let dialog = page.getByRole("dialog", { name: "Move back one step" });
  await dialog.getByLabel("Reason").fill("Date not confirmed yet");
  await dialog.getByRole("button", { name: "Move back" }).click();
  await expect(dialog).toBeHidden();
  await expect(status).toHaveAttribute("data-status", "requested");

  // Cancel event: also needs a reason.
  await more.click();
  await page.getByRole("menuitem", { name: "Cancel event" }).click();
  dialog = page.getByRole("dialog", { name: "Cancel this event" });
  await dialog.getByLabel("Reason").fill("Organiser called it off");
  await dialog.getByRole("button", { name: "Cancel event" }).click();
  await expect(dialog).toBeHidden();
  await expect(status).toHaveAttribute("data-status", "cancelled");
});
