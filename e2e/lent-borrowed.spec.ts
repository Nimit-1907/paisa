import { expect, test, type Page } from "@playwright/test";

import { signIn } from "./sign-in";

/** On a touch screen the keypad docks over the footer until it is put away. */
async function putKeypadAway(page: Page) {
  const done = page.getByRole("button", { name: "Done", exact: true });
  if (await done.first().isVisible()) await done.first().click();
}

/*
 * Lent and borrowed, end to end: lend Rahul ₹1,200, borrow ₹800 from Priya
 * due today, settle ₹500 of Rahul's, see the due line and net worth count
 * them, then delete every movement so the demo balances end as they began.
 */

async function add(
  page: Page,
  direction: "I lent" | "I borrowed",
  who: string,
  amount: string,
  dueToday: boolean,
) {
  // The screen's own Add: while it loads, the only one is the Add record button.
  await page
    .getByRole("main")
    .getByRole("button", { name: /^Add/ })
    .first()
    .click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("radio", { name: direction }).click();
  await sheet.locator("#debt-person").fill(who);
  await sheet.locator("#debt-amount").fill(amount);
  await putKeypadAway(page);
  if (dueToday) {
    await sheet.locator("#debt-due").click();
    await page
      .getByRole("button", { name: "Today", exact: true })
      .last()
      .click();
    // Today may close the panel itself; Done only if it is still open.
    await page
      .getByRole("button", { name: "Done", exact: true })
      .last()
      .click({ timeout: 2000 })
      .catch(() => {});
  }
  await sheet.getByRole("button", { name: /^Save money/ }).click();
  await expect(sheet).toBeHidden();
}

async function clear(page: Page, who: string) {
  await page.goto("/lent-borrowed");
  await page.getByRole("button", { name: new RegExp(who) }).click();
  const sheet = page.getByRole("dialog");
  const deletes = sheet.getByRole("button", { name: /^Delete:/ });
  // The history loads after the sheet opens: wait for it before counting.
  await expect(deletes.first()).toBeVisible();
  for (let left = await deletes.count(); left > 0; left -= 1) {
    await deletes.first().click();
    await expect(deletes).toHaveCount(left - 1);
  }
  await expect(deletes).toHaveCount(0);
  await expect(sheet).toContainText("All settled");
  await page.keyboard.press("Escape");
}

test("lend, borrow, settle, and see it everywhere it belongs", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/lent-borrowed");

  await add(page, "I lent", "Rahul", "1200", false);
  await add(page, "I borrowed", "Priya", "800", true);

  const rahul = page.getByRole("button", { name: /Rahul/ });
  await expect(rahul).toContainText("Owes you");
  await expect(rahul).toContainText("₹1,200");

  await rahul.click();
  const sheet = page.getByRole("dialog");
  await sheet.locator("#settle-amount").fill("500");
  await putKeypadAway(page);
  await sheet.getByRole("button", { name: "Save payment" }).click();
  await expect(sheet).toContainText("₹700");
  await page.keyboard.press("Escape");

  await page.goto("/home");
  await expect(
    page.getByRole("region", { name: "Coming up" }).getByText(/Priya/),
  ).toBeVisible();

  await page.goto("/accounts");
  await page.getByRole("button", { name: "Show net worth" }).click();
  await expect(
    page.locator("dt", { hasText: "Lent and borrowed" }),
  ).toBeVisible();

  await clear(page, "Rahul");
  await clear(page, "Priya");
});
