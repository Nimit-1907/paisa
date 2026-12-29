import { expect, type Page, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * Activity, the way it was approved: a month as its title, three totals that
 * are also the filter, a bar for each day, and the ledger under them.
 * Everything changed here is put back, so the demo account ends as it began.
 */
test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.waitForFunction(() => {
    const node = document.querySelector("main button");
    return node
      ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
      : false;
  });
});

const strip = (page: Page) => page.getByRole("slider", { name: "Go to a day" });
const days = (page: Page) => page.locator("main section[data-day]");
const total = (page: Page, name: string) =>
  page
    .getByRole("group", { name: "Show" })
    .getByRole("button", { name: new RegExp(`${name}$`) });
const row = (page: Page, index = 0) =>
  days(page).locator("button:not([aria-hidden])").nth(index);

test("a slide along the bars goes to that day, and scrolling moves them", async ({
  page,
}) => {
  const box = (await strip(page).boundingBox())!;
  const y = box.y + 20;
  await page.mouse.move(box.x + box.width * 0.8, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.3, y, { steps: 6 });
  await page.mouse.up();

  const at = Number(await strip(page).getAttribute("aria-valuenow"));
  expect(at).toBeGreaterThan(5);
  expect(at).toBeLessThan(14);
  // The first day under the bars is the one chosen, or the one before it.
  await expect
    .poll(() =>
      page.evaluate(() => {
        const bar = document.querySelector('[role="slider"]')!;
        const under = bar.getBoundingClientRect().bottom + 12;
        const day = [
          ...document.querySelectorAll<HTMLElement>("section[data-day]"),
        ].find((each) => each.getBoundingClientRect().bottom > under);
        return Number(day?.dataset.day?.slice(8));
      }),
    )
    .toBeLessThanOrEqual(at);

  // Stuck at the top, it brings the search along.
  await expect(
    page.getByRole("button", { name: "Search or add" }),
  ).toBeVisible();

  await page.waitForTimeout(450);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
  await expect(strip(page)).toHaveAttribute("aria-valuetext", /^Today, /);
});

test("the bars work from the keyboard, and the arrows do not change month", async ({
  page,
}) => {
  const month = await page.getByRole("heading", { level: 1 }).innerText();
  await strip(page).focus();
  await page.keyboard.press("Home");
  await expect(strip(page)).toHaveAttribute("aria-valuenow", "1");
  await page.keyboard.press("ArrowRight");
  await expect(strip(page)).toHaveAttribute("aria-valuenow", "2");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(month);
});

test("a total narrows the list to its kind, and says the same figure", async ({
  page,
}) => {
  const received = total(page, "Received");
  const before = (await received.textContent())!;
  await received.click();
  await page.waitForURL(/type=income/);
  await expect(received).toHaveAttribute("aria-pressed", "true");
  await expect(received).toHaveText(before);
  await expect(days(page).getByText("Salary credited")).toBeVisible();
  await expect(days(page).getByText("Netflix")).toHaveCount(0);

  await received.click();
  await expect(page).not.toHaveURL(/type=/);
  await expect(received).toHaveAttribute("aria-pressed", "false");
});

test("any month is two taps away, and says what was spent in it", async ({
  page,
}) => {
  const now = await page.getByRole("heading", { level: 1 }).innerText();
  const spent = /₹[\d,]+/.exec(await total(page, "Spent").innerText())![0];
  await page.getByRole("button", { name: /Choose a month/ }).click();
  const sheet = page.getByRole("dialog", { name: "Choose a month" });
  const chosen = sheet.getByRole("button", { pressed: true });
  // The figure on the month is the month's own.
  await expect(chosen).toContainText(spent);

  await sheet
    .getByRole("button", { name: /₹/ })
    .and(sheet.locator('[aria-pressed="false"]'))
    .last()
    .click();
  await expect(sheet).toBeHidden();
  await expect(page.getByRole("heading", { level: 1 })).not.toHaveText(now);
  await expect(page).toHaveURL(/m=\d{4}-\d{2}/);
  await expect(page.getByRole("button", { name: "Next month" })).toBeVisible();
});

test("the end of a month leads to the one before it", async ({ page }) => {
  await expect(page.getByText(/^That is all of /)).toBeAttached();
  const show = page.getByRole("button", { name: /^Show [A-Z][a-z]+$/ });
  const name = (await show.innerText()).replace("Show ", "");
  await show.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0);
});

test("a record says every time it happened, and leads to them all", async ({
  page,
}) => {
  await page.getByText("Netflix").first().click();
  const sheet = page.getByRole("dialog");
  const all = sheet.getByRole("button", { name: /^All \d+ times/ });
  await expect(all).toBeVisible();
  const times = /All (\d+) times/.exec(await all.innerText())![1];
  await all.click();

  const found = page.getByRole("search");
  await expect(found.getByRole("searchbox")).toHaveValue(/Netflix/);
  await expect(found.getByText(`${times} times since`)).toBeVisible();
  await expect(sheet).toHaveCount(0);

  // Back is the month again, not another page.
  await page.goBack();
  await expect(found).toHaveCount(0);
  await expect(days(page).first()).toBeVisible();
});

test("deleting puts the totals right at once, and Undo puts them back", async ({
  page,
}) => {
  const spent = total(page, "Spent");
  const before = (await spent.textContent())!;
  await page.getByText("Netflix").first().click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(days(page).getByText("Netflix")).toHaveCount(0);
  await expect(spent).not.toHaveText(before);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(days(page).getByText("Netflix").first()).toBeVisible();
  await expect(spent).toHaveText(before);
});

test("holding a record under a finger picks it, and Back lets go", async ({
  page,
}) => {
  const target = row(page, 1);
  const box = (await target.boundingBox())!;
  const session = await page.context().newCDPSession(page);
  const point = { x: box.x + 120, y: box.y + box.height / 2 };
  await session.send("Input.dispatchTouchEvent", {
    type: "touchStart",
    touchPoints: [point],
  });
  await page.waitForTimeout(700);
  await session.send("Input.dispatchTouchEvent", {
    type: "touchEnd",
    touchPoints: [],
  });

  // Held, not tapped and not a menu: one picked, and the dock steps aside.
  await expect(page.getByText("1 selected")).toBeVisible();
  await expect(target).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("menu")).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Main" })).toBeHidden();

  await page.goBack();
  await expect(page.getByRole("toolbar")).toHaveCount(0);
  await expect(page).toHaveURL(/\/records$/);
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
});

test("a link to a search opens it once, and leaves the address clean", async ({
  page,
}) => {
  await page.goto("/records?search=1&term=Netflix");
  await expect(page.getByRole("searchbox")).toHaveValue("Netflix");
  await expect(page).toHaveURL(/\/records$/);
  await page.getByRole("button", { name: "Close search" }).click();
  await expect(days(page).first()).toBeVisible();
  await expect(page).toHaveURL(/\/records$/);
});
