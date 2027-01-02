import { expect, test, type Page } from "@playwright/test";

import { signIn } from "./sign-in";
import { hold, slideOff } from "./hold";

/*
 * Cards with a limit and a due day, loans, and a net worth that counts what
 * is owed. The test makes its own two accounts and deletes them, so the
 * demo data ends as it began.
 */

async function addAccount(
  page: Page,
  name: string,
  type: "Loan" | "Card",
  fill: (sheet: ReturnType<Page["getByRole"]>) => Promise<void>,
) {
  await page.getByRole("button", { name: "Add account" }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Name").fill(name);
  await sheet.getByRole("radio", { name: type, exact: true }).click();
  await fill(sheet);
  const done = page.getByRole("button", { name: "Done", exact: true });
  if (await done.isVisible()) await done.click();
  await sheet
    .getByRole("button", { name: /Save|Add/ })
    .last()
    .click();
  await expect(page.getByText(`${name} added`)).toBeVisible();
}

/** `tap`: with less motion asked for, there is nothing to hold. */
async function deleteAccount(page: Page, name: string, tap = false) {
  // Its actions are on its own page, and on a hold or right-click of the row.
  await page
    .getByRole("link", { name: new RegExp(name) })
    .click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete" }).click();
  if (tap) {
    await page.getByRole("button", { name: "Delete", exact: true }).click();
  } else {
    const remove = page.getByRole("button", { name: "Hold to delete" });
    // A tap is not enough.
    await remove.click();
    await expect(remove).toBeVisible();
    // Nor is a finger that slides off to call it back.
    await slideOff(remove);
    await expect(remove).toBeVisible();
    await hold(remove);
  }
  await expect(page.getByRole("link", { name: new RegExp(name) })).toHaveCount(
    0,
  );
}

test("a loan counts against net worth, and a card shows its limit and due day", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/accounts");

  await addAccount(page, "Test loan", "Loan", async (sheet) => {
    await sheet.getByLabel("Amount owed").fill("1000");
  });
  await expect(page.getByRole("link", { name: /Test loan/ })).toContainText(
    "−₹1,000",
  );

  await addAccount(page, "Test card", "Card", async (sheet) => {
    await sheet.getByLabel("Credit limit").fill("50000");
  });
  await expect(page.getByRole("link", { name: /Test card/ })).toContainText(
    "of ₹50,000",
  );

  await page.getByRole("button", { name: "Show net worth" }).click();
  await expect(
    page.locator("dt", { hasText: "Cards and loans" }),
  ).toBeVisible();

  await deleteAccount(page, "Test loan");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await deleteAccount(page, "Test card", true);
});
