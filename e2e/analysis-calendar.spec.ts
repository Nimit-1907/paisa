import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * Analysis shows the month as a calendar of days, and a day opens its own
 * records on Records.
 */
test("a day on the calendar opens its records", async ({ page }) => {
  await signIn(page);
  await page.goto("/analysis");

  const calendar = page.getByRole("group", { name: "Day by day" });
  // A day with an amount, not "nothing spent": the demo spends most days.
  const spent = calendar
    .getByRole("link", { name: /: (?!nothing )[^:]* spent$/ })
    .first();
  await expect(spent).toBeVisible();
  const label = (await spent.getAttribute("aria-label")) ?? "";
  await spent.click();

  await page.waitForURL(/\/records\?.*from=(\d{4}-\d{2}-\d{2}).*to=\1/);
  // One day's records: the range chip names that day.
  const day = label.split(":")[0].replace(/^\w+, /, "");
  await expect(page.getByText(day).first()).toBeVisible();
});
