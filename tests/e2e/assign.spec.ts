import { expect, test } from "@playwright/test";
import { createEvent, serviceDb, signIn, staffId } from "./helpers";

test("Assign opens only the missing slots, keeps the rest behind Change, and saves a pick", async ({ page }, testInfo) => {
  const title = `E2E assign ${testInfo.project.name} ${Date.now()}`;
  const photographer = await staffId("Rico M.");
  const writer = await staffId("Liza C.");
  const id = await createEvent(title, { photographer_id: photographer });

  await signIn(page, "Grace S.");
  await page.goto("/needs-assignment");
  const card = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: title, exact: true }) });

  // Only the writer is missing: that picker is open and marked, the filled slots are a one-line summary.
  await expect(card.getByText("Missing: writer")).toBeVisible();
  await expect(card.getByLabel("Writer, missing")).toBeVisible();
  await expect(card.getByLabel(/^Photographer/)).toHaveCount(0);
  await expect(card.getByRole("definition").filter({ hasText: "Rico M." })).toBeVisible();

  // Change opens every slot, with the current pick selected.
  await card.getByRole("button", { name: "Change" }).click();
  await expect(card.getByLabel(/^Photographer/)).toHaveValue(photographer);

  await card.getByLabel("Writer, missing").selectOption(writer);
  await expect(page.getByText("Liza C. assigned as writer")).toBeVisible();

  // Saved, not just shown optimistically.
  await expect
    .poll(async () => (await serviceDb().from("events").select("writer_id").eq("id", id).single<{ writer_id: string | null }>()).data?.writer_id)
    .toBe(writer);
});
