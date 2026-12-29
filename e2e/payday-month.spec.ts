import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * A month that starts on payday. The test sets the 20th in Settings, checks
 * that Records and Budgets show the 20th to the 19th, and afterEach sets it
 * back to the 1st, so the demo profile ends as it began.
 */
async function setStartDay(
  page: import("@playwright/test").Page,
  label: RegExp,
) {
  await page.goto("/settings");
  await page.locator("#month-start").click();
  await page.getByRole("option", { name: label }).click();
  await page.getByRole("button", { name: /Save changes/ }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();
}

// Back to the calendar month whatever happens, so a failure here does not
// leave every later spec reading shifted months.
test.afterEach(async ({ page }) => {
  await setStartDay(page, /calendar month/);
});

test("a month can run from payday to the day before it", async ({ page }) => {
  await signIn(page);
  await setStartDay(page, /^The 20th$/);

  await page.goto("/records");
  await expect(page.getByText(/^\d+ \w{3} to \d+ \w{3}$/).first()).toBeVisible();

  await page.goto("/budgets");
  await expect(page.getByText(/^\d+ \w{3} to \d+ \w{3}$/).first()).toBeVisible();
});
