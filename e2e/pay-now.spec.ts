import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * On the demo user's weekly "Metro card top-up", due in the next week. The
 * test pays it and undoes it, so the schedule ends where it began.
 *
 * The seed puts it two days after today (supabase/seed.sql), so the day of
 * the month is worked out rather than written down: a fixed "19" was only
 * right on the day the test was written.
 */
const DUE_DAY = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  timeZone: "Asia/Kolkata",
}).format(new Date(Date.now() + 2 * 24 * 60 * 60 * 1000));
test("Recurring's due-soon rule can be paid now, and Undo puts it back", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/recurring");

  const dueSoon = page.getByRole("region", { name: /Due soon/ });
  const row = dueSoon
    .getByRole("listitem")
    .filter({ hasText: "Metro card top-up" });
  await expect(row).toContainText(DUE_DAY);

  await row.getByRole("button", { name: /Mark paid/ }).click();
  await expect(page.getByText("Paid early")).toBeVisible();

  // Paid: the rule has moved on a week, out of the next seven days.
  await expect(row).toHaveCount(0);

  // Undo deletes the record and the schedule comes back to the same day.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row).toContainText(DUE_DAY);
  await expect(row.getByRole("button", { name: /Mark paid/ })).toBeVisible();
});

/*
 * A refreshed screen could arrive and wait to be drawn until something else
 * on it changed (components/layout/refresh-wake.tsx), about one time in
 * eight. So this asks often enough to meet it.
 */
test("a payment and its Undo show at once, every time", async ({ page }) => {
  await signIn(page);
  await page.goto("/recurring");
  const pay = page.getByRole("button", {
    name: "Mark paid: Metro card top-up",
  });
  await expect(pay).toBeVisible();

  for (let round = 0; round < 10; round++) {
    await pay.click();
    const undo = page.getByRole("button", { name: "Undo" }).first();
    await expect(undo).toBeVisible();
    // Soft, so a slow one still gets its Undo and the schedule its day.
    await expect.soft(pay).toHaveCount(0, { timeout: 2_500 });
    await undo.click();
    await expect(pay).toBeVisible({ timeout: 2_500 });
  }
});

test("Records no longer carries an Upcoming card", async ({ page }) => {
  await signIn(page);
  await expect(page.getByRole("region", { name: "Upcoming" })).toHaveCount(0);
});
