import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * Search reads more than the note. Against the demo data: Netflix is ₹649,
 * the groceries never say "groceries" in their notes, and HDFC Savings is an
 * account name.
 */

async function search(page: import("@playwright/test").Page, term: string) {
  await page.goto("/records?search=1");
  const dialog = page.getByRole("dialog");
  const box = dialog.locator("input").first();
  await box.fill(term);
  await box.press("Enter");
  return dialog;
}

test("a number finds records by their amount", async ({ page }) => {
  await signIn(page);
  const dialog = await search(page, "649");
  await expect(
    dialog.getByRole("button", { name: /Netflix.*By amount/ }).first(),
  ).toBeVisible();
});

test("a category name finds records whose notes never say it", async ({
  page,
}) => {
  await signIn(page);
  const dialog = await search(page, "groceries");
  await expect(
    dialog.getByRole("button", { name: /DMart run.*By category/ }).first(),
  ).toBeVisible();
});

test("an account name finds the records on it", async ({ page }) => {
  await signIn(page);
  const dialog = await search(page, "hdfc");
  await expect(dialog.getByText(/By account · .* HDFC Savings/).first())
    .toBeVisible();
});
