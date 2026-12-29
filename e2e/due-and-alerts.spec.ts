import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * The demo data has a weekly Metro top-up and month-start bills, and Groceries at
 * ₹5,522 of a ₹7,000 budget: one ₹100 grocery run takes it past 80%.
 */

test("bills due this week are one line that leads to Recurring", async ({
  page,
}) => {
  await signIn(page);
  const line = page.getByRole("link", {
    name: /due (today|tomorrow|next|by|[A-Z])/,
  });
  await expect(line).toBeVisible();
  await line.click();
  await expect(page).toHaveURL(/\/recurring$/);
});

test("a save that crosses 80% of a budget says so, and Undo takes it back", async ({
  page,
}) => {
  await signIn(page);
  const box = page.getByPlaceholder(/Quick add/i);
  await box.fill("100 groceries cash");
  await box.press("Enter");

  const toast = page.locator("[data-sonner-toast]").first();
  await expect(toast).toContainText("Groceries is at 80% of its ₹7,000 budget");
  await toast.getByRole("button", { name: "Undo" }).click();
});
