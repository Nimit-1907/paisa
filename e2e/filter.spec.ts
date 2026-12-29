import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

test("the filter offers what the type can have, and dates show a range", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("button", { name: /^Filter/ }).click();
  const sheet = page.getByRole("dialog", { name: "Filter" });

  // All: two labelled grids, so the two "Gifts" can be told apart.
  await expect(sheet.getByText("Spending categories")).toBeVisible();
  await expect(sheet.getByText("Income categories")).toBeVisible();

  // Spent, chosen in the totals: no income categories on offer.
  await page.keyboard.press("Escape");
  const spent = page.getByRole("button", { name: /Spent$/ });
  await spent.click();
  await expect(spent).toHaveAttribute("aria-pressed", "true");
  await page.waitForURL(/type=expense/);
  await page.getByRole("button", { name: /^Filter/ }).click();
  await expect(sheet.getByRole("checkbox", { name: "Food" })).toBeVisible();
  await expect(sheet.getByRole("checkbox", { name: "Salary" })).toHaveCount(0);

  // Dates show a range instead of the month: the title is the
  // range, and the day bars, which are one month's, step aside.
  await sheet.getByRole("button", { name: "Last 3 months" }).click();
  await sheet.getByRole("button", { name: "Show results" }).click();

  const chip = page.getByRole("button", { name: /^Show [A-Z][a-z]+\. Clear / });
  await expect(chip).toBeVisible();
  await expect(page.getByRole("slider")).toHaveCount(0);
  await expect(page.locator("main section[aria-label]").first()).toBeVisible();

  // It goes back to the month.
  await chip.click();
  await expect(chip).toHaveCount(0);
  await expect(page).not.toHaveURL(/from=/);
});

