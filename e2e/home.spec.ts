import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

/**
 * Home and Add Record, the two screens the redesign rebuilt rather than
 * restyled. What every screen has to pass is in polish.spec.ts.
 */
test.beforeEach(async ({ page }) => {
  await signIn(page, "/home");
});

test("opens on the month, and steps back to one that says it is past", async ({
  page,
}) => {
  await expect(page).toHaveURL(/\/home$/);
  const balance = page.getByRole("region", { name: "Available balance" });
  await expect(balance).toContainText("Right now");
  await expect(balance).toContainText("available");
  // Nothing to step forward to from the month you are in.
  await expect(page.getByRole("link", { name: "Next month" })).toHaveCount(0);

  await page.getByRole("link", { name: "Previous month" }).click();
  await page.waitForURL(/\/home\?m=/);
  // The balance is still today's, so it has to say so.
  await expect(balance).toContainText("Right now, not in");
  await expect(page.getByRole("link", { name: "Next month" })).toBeVisible();
});

test("agrees with Accounts about the balance", async ({ page }) => {
  const figure = page
    .getByRole("region", { name: "Available balance" })
    .locator("p")
    .nth(1);
  const home = /₹[\d,.]+/.exec((await figure.innerText()).replace(/\s/g, ""));
  expect(home).not.toBeNull();

  await page.goto("/accounts");
  const accounts = page.getByRole("region", { name: /total balance/i });
  await expect(accounts).toBeVisible();
  expect((await accounts.innerText()).replace(/\s/g, "")).toContain(home![0]);
});

test("agrees with Budgets on what is left, and Activity never says left", async ({
  page,
}) => {
  const text = async (part: ReturnType<typeof page.getByRole>) =>
    (await part.innerText()).replace(/\s+/g, " ");
  const left = /₹\s?[\d,.]+ left (to spend|in budgets)/;

  const home = left.exec(
    await text(page.getByRole("link", { name: /left (to spend|in budgets)/i })),
  );
  expect(home).not.toBeNull();

  await page.goto("/budgets");
  const budgets = page.getByRole("region", {
    name: /left (to spend|in budgets)/i,
  });
  await expect(budgets).toBeVisible();
  expect(await text(budgets)).toContain(home![0]);

  await page.goto("/records");
  const month = page.getByRole("region", { name: "Spent this month" });
  await expect(month).toBeVisible();
  expect(await text(month)).not.toMatch(/left/i);
});

test("counts the same bills as Activity", async ({ page }) => {
  const bills = /(\d+ bills|\S.*) due (today|tomorrow|next \w+|by \w+|\w+)/;
  const due = page.locator('main a[href="/recurring"]');
  const home = bills.exec(await due.innerText());
  expect(home).not.toBeNull();

  await page.goto("/records");
  await expect(due).toContainText(home![0]);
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
