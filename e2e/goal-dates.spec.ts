import { expect, test } from "@playwright/test";

import { deleteDemoRowsNamed } from "./cleanup";
import { signIn } from "./sign-in";

/*
 * A goal with a date: what each month needs, and whether it is on track.
 * Made and removed here; afterAll clears anything a failed run left.
 */
const GOAL = `E2E Dated goal ${Date.now().toString(36).slice(-5)}`;

test.afterAll(async () => {
  await deleteDemoRowsNamed("E2E Dated", ["investment_goals"]);
});

test("a goal with a date says what each month needs", async ({ page }) => {
  await signIn(page);
  await page.goto("/investments/goals");
  await page.getByRole("button", { name: "New goal" }).click();

  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill(GOAL);
  await sheet.locator("#goal-target").fill("60000");
  const done = page.getByRole("button", { name: "Done", exact: true });
  if (await done.first().isVisible()) await done.first().click();

  // A year from the panel's own month, through its typed entry.
  await sheet.locator("#goal-date").click();
  const nextYear = new Date().getFullYear() + 1;
  await page.getByRole("button", { name: /Type the date/ }).click();
  await page.keyboard.type(`3006${nextYear}`);
  await page.getByRole("button", { name: "Done", exact: true }).last().click();

  await sheet.getByRole("button", { name: "Add goal" }).click();
  await page.getByRole("link", { name: new RegExp(GOAL) }).click();
  await page.waitForURL(/\/investments\/goals\/[0-9a-f-]+/);

  await expect(page.getByText(/a month needed/)).toBeVisible();
  await expect(page.getByText(/Behind by .* a month/)).toBeVisible();
});
