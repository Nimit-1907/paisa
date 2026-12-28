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

  // Expense: no income categories on offer.
  await sheet.getByRole("radio", { name: "Expense" }).click();
  await expect(sheet.getByRole("checkbox", { name: "Food" })).toBeVisible();
  await expect(sheet.getByRole("checkbox", { name: "Salary" })).toHaveCount(0);

  // Dates show a range instead of the month: the switcher becomes a chip,
  // and the hero and the count cover the whole range.
  await sheet.getByRole("button", { name: "Last 3 months" }).click();
  await sheet.getByRole("button", { name: "Show results" }).click();

  const chip = page.getByRole("button", { name: /and show the month$/ });
  await expect(chip).toBeVisible();
  await expect(page.getByText(/^\d+ records?$/)).not.toHaveText(/^0 records$/);

  // × goes back to the month.
  await chip.click();
  await expect(chip).toHaveCount(0);
  await expect(page).not.toHaveURL(/from=/);
});

test("search is search only; filtering is the Filter button's", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("button", { name: "Search" }).first().click();
  await expect(page.getByText("Or narrow it down")).toHaveCount(0);
});
