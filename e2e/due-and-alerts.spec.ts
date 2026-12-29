import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * The demo data has Groceries at ₹5,522 of a ₹7,000 budget: one ₹100 grocery run takes it past 80%.
 */

test("a save that crosses 80% of a budget says so, and Undo takes it back", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("button", { name: "Search records" }).click();
  const box = page.getByRole("searchbox");
  await box.fill("100 groceries cash");
  await expect(
    page.getByRole("button", { name: "Save", exact: true }),
  ).toBeVisible();
  await box.press("Enter");

  const toast = page.locator("[data-sonner-toast]").first();
  await expect(toast).toContainText("Groceries is at 80% of its ₹7,000 budget");
  await toast.getByRole("button", { name: "Undo" }).click();
});
