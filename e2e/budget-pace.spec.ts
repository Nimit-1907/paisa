import { expect, type Page, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * Budgets looks ahead: what is safe a day once bills are set aside, where
 * the month ends at this pace, and one day line down every budget. What a
 * test sets it takes back, so the demo data ends as it began.
 */
test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.goto("/budgets");
});

const sheet = (page: Page) => page.getByRole("dialog");

test("a month limit takes over the card, and Undo gives it back", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Set a limit for the whole month" })
    .click();
  await sheet(page).getByRole("button", { name: "9", exact: true }).click();
  await page.keyboard.type("0000");
  await sheet(page).getByRole("button", { name: "Save ₹90,000" }).click();
  await expect(sheet(page)).toHaveCount(0);

  const limit = page.getByRole("button", { name: /month limit/ });
  await expect(limit).toContainText("90,000");
  await expect(
    page.getByRole("region", { name: "left to spend" }),
  ).toBeVisible();

  // The amount it opens with is typed over, not added to.
  await limit.click();
  await page.keyboard.type("8");
  await expect(
    sheet(page).getByRole("button", { name: "Save ₹8", exact: true }),
  ).toBeVisible();
  await sheet(page).getByRole("button", { name: "Remove" }).click();
  await expect(
    page.getByRole("button", { name: "Set a limit for the whole month" }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(limit).toContainText("90,000");
  await limit.click();
  await sheet(page).getByRole("button", { name: "Remove" }).click();
  await expect(limit).toHaveCount(0);
});

test("the day line looks ahead and comes back", async ({ page }) => {
  const line = page.getByRole("slider", { name: "Day of the month" });
  const list = page.getByRole("region", { name: "By category" });
  await expect(line).toHaveAttribute("aria-valuetext", /^Today,/);

  // Only from the third day is there a pace to look ahead with.
  const last = Number(await line.getAttribute("aria-valuemax"));
  const today = Number(await line.getAttribute("aria-valuenow"));
  await line.focus();
  await page.keyboard.press("Home");
  await page.keyboard.press("End");
  await expect(line).toHaveAttribute("aria-valuenow", String(last));
  if (last > today) {
    await expect(list.getByRole("heading")).toHaveText(/over by \d+ \w+$/i);
    await expect(list).toContainText("with the bills still to come");
    await page.getByRole("button", { name: "Back to today" }).click();
  }
  await expect(line).toHaveAttribute("aria-valuetext", /^Today,/);
  await expect(list.getByRole("heading")).toHaveText(/^By category/);
});

test("a new budget can be taken back", async ({ page }) => {
  await page.getByRole("button", { name: "Add", exact: true }).click();
  const pill = sheet(page)
    .getByRole("group", { name: "Category" })
    .getByRole("button")
    .first();
  const name = ((await pill.textContent()) ?? "").trim();
  await expect(
    sheet(page).getByRole("button", { name: "Enter an amount" }),
  ).toBeDisabled();
  await page.keyboard.type("1500");
  await expect(
    sheet(page).getByRole("button", { name: "Choose a category" }),
  ).toBeDisabled();
  await pill.click();
  await sheet(page).getByRole("button", { name: "Save ₹1,500" }).click();

  // In the list: the toast that says so is a list item too.
  const row = page
    .getByRole("region", { name: "By category" })
    .getByRole("listitem")
    .filter({ hasText: name });
  await expect(row).toContainText("1,500");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(row).toHaveCount(0);
});

test("Back closes the sheet, not the page", async ({ page }) => {
  await page.getByRole("listitem").getByRole("button").first().click();
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toHaveCount(0);
  await expect(page).toHaveURL(/\/budgets/);
});

test("a month that is over says how it went, with no day line", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Previous month" }).click();
  await expect(page).toHaveURL(/m=\d{4}-\d{2}/);
  await expect(page.getByRole("slider")).toHaveCount(0);
});

test("a message is not over the number keys of the next budget", async ({
  page,
}) => {
  const rows = page.getByRole("region", { name: "By category" });
  const row = rows.getByRole("listitem").getByRole("button").first();
  const said = page.locator("[data-sonner-toast]");

  // Saved as it is: a message with Undo, and nothing changed.
  await row.click();
  await sheet(page)
    .getByRole("button", { name: /^Save ₹/ })
    .click();
  await expect(sheet(page)).toHaveCount(0);
  await expect(said).toBeVisible();

  await row.click();
  await expect(said).toBeHidden({ timeout: 1500 });
  await sheet(page).getByRole("button", { name: "Close" }).click();
  await expect(said).toBeVisible();
});
