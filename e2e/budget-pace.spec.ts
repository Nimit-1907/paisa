import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * Budgets looks ahead: what is safe a day once bills are set aside, where
 * the month ends at this pace, and an optional limit for the whole month.
 * The test sets a limit and removes it, so the demo data ends as it began.
 */
test("a month limit takes over the hero, and the month says where it is heading", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/budgets");

  await expect(page.getByText(/^At this pace:/)).toBeVisible();

  await page
    .getByRole("button", { name: "Set a limit for the whole month" })
    .click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toBeVisible();
  await page.keyboard.type("90000");
  // On a touch screen the keypad docks over the footer until it is put away.
  const done = page.getByRole("button", { name: "Done", exact: true });
  if (await done.isVisible()) await done.click();
  await sheet.getByRole("button", { name: "Save limit" }).click();

  const limitRow = page.getByRole("button", { name: /^Month limit/ });
  await expect(limitRow).toContainText("90,000");
  await expect(page.getByText(/of ₹90,000/)).toBeVisible();

  await limitRow.click();
  await page.getByRole("button", { name: "Remove the month's limit" }).click();
  await expect(
    page.getByRole("button", { name: "Set a limit for the whole month" }),
  ).toBeVisible();
});
