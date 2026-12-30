import { expect, type Locator, type Page, test } from "@playwright/test";

import { deleteDemoRows } from "./cleanup";
import { signIn } from "./sign-in";

/**
 * Home and Add Record, the two screens the redesign rebuilt rather than
 * restyled. What every screen has to pass is in polish.spec.ts.
 */
test.beforeEach(async ({ page }) => {
  await signIn(page, "/home");
  // A tap before React has the page does nothing.
  await page.waitForFunction(() => {
    const node = document.querySelector("main button");
    return node
      ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
      : false;
  });
});

/** The balance under the card. It is the first row that leads to Accounts. */
const available = (page: Page) =>
  page.getByRole("main").getByRole("link", { name: /available/ });
/** What the violet card leads with, on an account that has a budget. */
const card = (page: Page) =>
  page.getByRole("region", { name: /^Left (to spend|in budgets)$/ });
const figure = async (part: Locator) =>
  /₹[\d,]+/.exec((await part.innerText()).replace(/\s/g, ""))![0];

test("opens on the month, and steps back to one that says it is past", async ({
  page,
}) => {
  await expect(page).toHaveURL(/\/home$/);
  await expect(card(page)).toBeVisible();
  await expect(page.getByRole("region", { name: "Coming up" })).toBeVisible();
  // Nothing to step forward to from the month you are in.
  await expect(page.getByRole("link", { name: "Next month" })).toHaveCount(0);

  await page.getByRole("link", { name: "Previous month" }).click();
  await page.waitForURL(/\/home\?m=/);
  // The balance is still today's, so it has to say so.
  await expect(available(page)).toContainText("available today");
  // Neither paying nor adding belongs to a month that is over.
  await expect(page.getByRole("region", { name: "Coming up" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Add again" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Next month" })).toBeVisible();
});

test("agrees with Accounts about the balance", async ({ page }) => {
  const home = await figure(available(page));
  await page.goto("/accounts");
  const accounts = page.getByRole("region", { name: /total balance/i });
  await expect(accounts).toBeVisible();
  expect((await accounts.innerText()).replace(/\s/g, "")).toContain(home);
});

test("agrees with Budgets on what is left, and Activity never says left", async ({
  page,
}) => {
  const text = async (part: Locator) =>
    (await part.innerText()).replace(/\s+/g, " ");
  const left = /₹\s?[\d,.]+ left (to spend|in budgets)/;

  const home = left.exec(await text(card(page)));
  expect(home).not.toBeNull();

  await page.goto("/budgets");
  const budgets = page.getByRole("region", {
    name: /left (to spend|in budgets)/i,
  });
  await expect(budgets).toBeVisible();
  expect(await text(budgets)).toContain(home![0]);

  await page.goto("/records");
  const totals = page.getByRole("group", { name: "Show" });
  await expect(totals).toBeVisible();
  expect(await text(totals)).not.toMatch(/left/i);
});

test("a record opens the sheet Activity opens, and can be deleted there", async ({
  page,
}) => {
  const recent = page.getByRole("region", { name: "Recent" });
  const rows = recent.getByRole("listitem");
  const before = await recent.innerText();
  await rows.first().getByRole("button").last().click();

  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("button", { name: "Edit" })).toBeVisible();
  // The phone's Back closes the sheet, not the app.
  await page.goBack();
  await expect(sheet).toHaveCount(0);
  await expect(page).toHaveURL(/\/home$/);

  await rows.first().getByRole("button").last().click();
  await sheet.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("Record deleted")).toBeVisible();
  await expect.poll(() => recent.innerText()).not.toBe(before);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => recent.innerText()).toBe(before);
});

test("Add again saves in one tap, and Undo takes it back", async ({ page }) => {
  const before = await figure(available(page));
  const again = page
    .getByRole("region", { name: "Add again" })
    .getByRole("button")
    .first();
  await again.click();

  await expect(page.getByText(/^Saved ₹/)).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect.poll(() => figure(available(page))).not.toBe(before);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect.poll(() => figure(available(page))).toBe(before);
});

test("a bill is marked paid from Home, and Undo brings it back", async ({
  page,
}) => {
  const list = page.getByRole("region", { name: "Coming up" });
  const before = (await list.innerText()).replace(/\s+/g, " ");
  const pay = list.getByRole("button", { name: /^Mark paid/ });
  const label = (await pay.first().getAttribute("aria-label"))!;
  const unpaid = await pay.count();

  await pay.first().click();
  await expect(page.getByText("Paid early")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();

  await expect(list.getByRole("button", { name: label })).toBeVisible();
  await expect(pay).toHaveCount(unpaid);
  await expect
    .poll(async () => (await list.innerText()).replace(/\s+/g, " "))
    .toBe(before);
});

test("a bill just paid cannot be paid again while Home catches up", async ({
  page,
}) => {
  const list = page.getByRole("region", { name: "Coming up" });
  const pay = list.getByRole("button", { name: /^Mark paid/ });
  const label = (await pay.first().getAttribute("aria-label"))!;
  const unpaid = await pay.count();

  // A slow phone: the refreshed Home arrives late.
  await page.route("**/home*", async (route) => {
    if (route.request().method() === "GET") {
      await new Promise((resolve) => setTimeout(resolve, 2000));
    }
    await route.continue();
  });
  await pay.first().click();
  await expect(page.getByText("Paid early")).toBeVisible();
  await expect(list.getByRole("status")).toHaveText("Paid", { timeout: 1000 });
  await expect(list.getByRole("button", { name: label })).toHaveCount(0);

  // Once it has caught up, Undo brings the bill back.
  await expect(list.getByRole("status")).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(list.getByRole("button", { name: label })).toBeVisible();
  await expect(pay).toHaveCount(unpaid);
});

test("an Undo quicker than the refresh does not leave the bill Paid", async ({
  page,
}) => {
  const list = page.getByRole("region", { name: "Coming up" });
  const pay = list.getByRole("button", { name: /^Mark paid/ });
  const label = (await pay.first().getAttribute("aria-label"))!;
  const unpaid = await pay.count();

  // Every refreshed Home arrives late, so the Undo is always first.
  await page.route("**/home*", async (route) => {
    if (route.request().method() === "GET") {
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    await route.continue();
  });
  await pay.first().click();
  await expect(list.getByRole("status")).toHaveText("Paid");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(list.getByRole("button", { name: label })).toBeVisible();
  await page.waitForLoadState("networkidle");
  await expect(pay).toHaveCount(unpaid);
});

test("a category opens on its largest spends", async ({ page }) => {
  const went = page.getByRole("region", { name: "Where it went" });
  const first = went.getByRole("button").first();
  const spends = went.getByRole("list", { name: /^Largest in / });
  await expect(spends).toHaveCount(0);
  await first.click();
  await expect(first).toHaveAttribute("aria-expanded", "true");
  await expect(spends.getByRole("listitem").first()).toContainText("₹");
  await first.click();
  await expect(spends).toHaveCount(0);
});

test("the day under the bars opens that day in Activity", async ({ page }) => {
  await page.getByRole("slider", { name: "Spending by day" }).focus();
  await page.keyboard.press("Home");
  await card(page).getByRole("link").click();
  await page.waitForURL(/\/records\?from=(\d{4}-\d{2}-\d{2})&to=\1$/);
});

test("the first bill can be paid without scrolling, and nothing slides the page", async ({
  page,
}) => {
  await page.setViewportSize({ width: 411, height: 709 });
  const pay = page.getByRole("button", { name: /^Mark paid/ }).first();
  const bar = page.getByRole("navigation", { name: "Main" });
  const button = (await pay.boundingBox())!;
  expect(button.y + button.height).toBeLessThanOrEqual(
    (await bar.boundingBox())!.y,
  );

  await page.setViewportSize({ width: 360, height: 640 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
});

test("reads any day of the month from the keyboard", async ({ page }) => {
  const ribbon = page.getByRole("slider", { name: "Spending by day" });
  await expect(ribbon).toHaveAttribute("aria-valuetext", /^Today: /);

  await ribbon.focus();
  await page.keyboard.press("Home");
  await expect(ribbon).toHaveAttribute("aria-valuenow", "1");
  await page.keyboard.press("End");
  await expect(ribbon).toHaveAttribute("aria-valuetext", /^Today: /);
});

test("Add Record fits a 360 by 640 phone without scrolling", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await page.getByRole("button", { name: "Add record" }).click();
  const save = page.getByRole("button", { name: "Enter an amount" });
  await expect(save).toBeInViewport({ ratio: 1 });

  const { hidden, sideways } = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]')!;
    const body = [...dialog.querySelectorAll("div")].find(
      (node) => getComputedStyle(node).overflowY === "auto",
    )!;
    return {
      hidden: body.scrollHeight - body.clientHeight,
      sideways: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  expect(hidden).toBeLessThanOrEqual(0);
  expect(sideways).toBeLessThanOrEqual(0);
});

test("says when more went out than came in, and stops calling it safe", async ({
  page,
}) => {
  const main = page.getByRole("main");
  const short = main.getByRole("link", { name: /more out than in/ });
  await expect(card(page)).toContainText("is safe");
  await expect(short).toHaveCount(0);

  try {
    // Rent has no budget, so the budget itself stays as it was.
    await page
      .getByRole("button", { name: /add record/i })
      .first()
      .click();
    const sheet = page.getByRole("dialog", { name: "Add record" });
    await sheet.getByLabel("Amount").pressSequentially("50000");
    await sheet.getByLabel("Note", { exact: true }).fill("E2E short");
    await sheet
      .getByRole("group", { name: "Category" })
      .getByRole("button", { name: "Rent" })
      .click();
    await sheet.getByRole("button", { name: /^Save ₹50,000 to/ }).click();
    await expect(sheet).toBeHidden();

    await expect(short).toBeVisible();
    await expect(card(page)).toContainText("keeps to budget");
    await expect(card(page)).not.toContainText("is safe");
    await short.click();
    await expect(page).toHaveURL(/\/analysis/);
  } finally {
    await deleteDemoRows([
      { table: "transactions", column: "note", pattern: "E2E short" },
    ]);
  }
});

test("bills after the month ends are not in what it still has to pay", async ({
  page,
}) => {
  const list = page.getByRole("region", { name: "Coming up" });
  await expect(list).toContainText(/set aside|this month|next month/);
  await expect(list).not.toContainText("to pay");
});
