import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * Search reads more than the note. Against the demo data: Netflix is ₹649,
 * the groceries never say "groceries" in their notes, and HDFC Savings is an
 * account name.
 */

async function search(page: import("@playwright/test").Page, term: string) {
  await page.goto("/records?search=1");
  const found = page.getByRole("search");
  const box = found.getByRole("searchbox");
  await box.fill(term);
  await box.press("Enter");
  return found;
}

test("a number finds records by their amount", async ({ page }) => {
  await signIn(page);
  const found = await search(page, "649");
  await expect(
    found.getByRole("button", { name: /Netflix.*649/ }).first(),
  ).toBeVisible();
});

test("a category name finds records whose notes never say it", async ({
  page,
}) => {
  await signIn(page);
  const found = await search(page, "groceries");
  await expect(
    found.getByRole("button", { name: /DMart run.*Groceries/ }).first(),
  ).toBeVisible();
});

test("an account name finds the records on it", async ({ page }) => {
  await signIn(page);
  const found = await search(page, "hdfc");
  await expect(
    found.getByRole("button", { name: /HDFC Savings/ }).first(),
  ).toBeVisible();
});
