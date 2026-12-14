import { expect, test, type Page } from "@playwright/test";
import { createEvent, signIn } from "./helpers";

const SIGN_IN = "Sign in with your PIN";

const inColumn = (page: Page, column: string, title: string) =>
  page.getByRole("listitem", { name: new RegExp(`^${column},`) }).getByRole("article", { name: title });

test("the Move button saves a card's next stage; signed-out viewers aren't offered it", async ({ page }, testInfo) => {
  const title = `E2E move ${testInfo.project.name} ${Date.now()}`;
  const id = await createEvent(title);
  const move = page.getByRole("button", { name: `Move ${title} to Scheduled` });

  // Signed out: the card shows, with no way to move it, and the page says how to get one.
  await page.goto("/board");
  await expect(inColumn(page, "Requested", title)).toBeVisible();
  await expect(move).toHaveCount(0);
  await expect(page.getByRole("link", { name: SIGN_IN })).toBeVisible();

  await signIn(page, "Grace S.");
  await page.goto("/board");
  await expect(page.getByRole("link", { name: SIGN_IN })).toHaveCount(0);
  await move.click();
  await expect(inColumn(page, "Scheduled", title)).toBeVisible();

  // Survives a reload, so it was saved and not just shown optimistically.
  await page.reload();
  await expect(inColumn(page, "Scheduled", title)).toBeVisible();
  await page.goto(`/events/${id}`);
  await expect(page.getByTestId("event-status")).toHaveAttribute("data-status", "scheduled");
});
