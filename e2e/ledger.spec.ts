import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

test("records read as a ledger: dates in a rail, records beside them, no day totals", async ({
  page,
}) => {
  await signIn(page);

  // The newest day: its rail shows the date and the weekday, never "Today",
  // which is the section's own name. Not tied to today's date, so the test
  // holds on a day with nothing recorded yet.
  const days = page.locator("main section[data-day]");
  await expect(days.first().getByRole("heading", { level: 2 })).toHaveText(
    /^\d{1,2}\s*(Mon|Tue|Wed|Thu|Fri|Sat|Sun)/,
  );
  await expect(days.first().getByRole("listitem").first()).toBeVisible();

  // The rows only: no day total, no running balance under them.
  await expect(days.getByText("Day total")).toHaveCount(0);
  await expect(days.getByText(/ left$/)).toHaveCount(0);
});
