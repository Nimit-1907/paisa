import { expect, type Page, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * Insights is one period and one side of the ledger. The period is the
 * title; everything under it opens its own records on Activity.
 */
test.beforeEach(async ({ page }) => {
  await signIn(page);
  await page.goto("/analysis");
});

const choose = (page: Page) =>
  page.getByRole("button", { name: /Choose a period/ });
const show = (page: Page) => page.getByRole("group", { name: "Show" });

test("a day on the calendar is named above it, then opens its records", async ({
  page,
}) => {
  const calendar = page.getByRole("group", { name: "Day by day" });
  // A day with an amount, not "nothing spent": the demo spends most days.
  const day = calendar
    .getByRole("button", { name: /: (?!nothing )[^:]* spent$/ })
    .first();
  const section = page.getByRole("region", { name: "Day by day" });
  await expect(section.getByRole("link")).toContainText("Biggest day");

  const name = ((await day.getAttribute("aria-label")) ?? "").split(":")[0];
  await day.click();
  await expect(day).toHaveAttribute("aria-pressed", "true");
  await expect(section.getByRole("link")).toContainText(name);

  await section.getByRole("link").click();
  await page.waitForURL(/\/records\?.*from=(\d{4}-\d{2}-\d{2}).*to=\1/);
  await expect(page.getByText(name.replace(/^\w+ /, "")).first()).toBeVisible();
});

test("the totals choose the side", async ({ page }) => {
  await show(page)
    .getByRole("button", { name: /Received/ })
    .click();
  await expect(page).toHaveURL(/t=income/);
  await expect(
    show(page).getByRole("button", { name: /Received/ }),
  ).toHaveAttribute("aria-pressed", "true");
  // Last week is about spending.
  await expect(page.getByRole("region", { name: "Last week" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Where it went" })).toHaveCount(
    0,
  );
});

test("a period is chosen from its title", async ({ page }) => {
  const title = page.getByRole("heading", { level: 1 });
  const sheet = page.getByRole("dialog", { name: "Choose a period" });

  await choose(page).click();
  await sheet.getByRole("radio", { name: "Week" }).click();
  await sheet.getByRole("button", { name: /^Last week/ }).click();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/p=week/);
  await expect(title).toHaveText(/^\d+( \w+)? to \d+ \w+$/);

  // The week's days are one row to slide along.
  const bars = page.getByRole("slider", { name: "Day by day" });
  await bars.focus();
  await page.keyboard.press("Home");
  await expect(bars).toHaveAttribute("aria-valuenow", "1");
  await page.keyboard.press("ArrowRight");
  await expect(bars).toHaveAttribute("aria-valuenow", "2");

  await choose(page).click();
  await sheet.getByRole("radio", { name: "Year" }).click();
  await sheet
    .getByRole("button")
    .filter({ hasText: /^20\d\d/ })
    .first()
    .click();
  await expect(page).toHaveURL(/p=year/);
  await expect(title).toHaveText(/^20\d\d$/);
  await expect(page.getByRole("region", { name: "Last week" })).toHaveCount(0);
  await expect(
    page.getByRole("slider", { name: "Month by month" }),
  ).toBeVisible();

  await choose(page).click();
  await sheet.getByRole("radio", { name: "Range" }).click();
  await sheet.getByRole("button", { name: /^Show \d+ days?$/ }).click();
  await expect(page).toHaveURL(/p=custom/);
});

test("Back closes the period sheet and keeps the screen", async ({ page }) => {
  await choose(page).click();
  const sheet = page.getByRole("dialog", { name: "Choose a period" });
  await expect(sheet).toBeVisible();
  await page.goBack();
  await expect(sheet).toBeHidden();
  await expect(page).toHaveURL(/\/analysis/);
});

test("the next arrow is there only when there is a next", async ({ page }) => {
  const next = page.getByRole("button", { name: "Next period" });
  await expect(
    page.getByRole("button", { name: "Previous period" }),
  ).toBeVisible();
  await expect(next).toHaveCount(0);
  await page.getByRole("button", { name: "Previous period" }).click();
  await expect(next).toBeVisible();
  await next.click();
  await expect(next).toHaveCount(0);
});

test("a month is chosen from a range of the same days", async ({ page }) => {
  await page.goto("/analysis?p=custom&from=2026-11-01&to=2026-11-30");
  await choose(page).click();
  const sheet = page.getByRole("dialog", { name: "Choose a period" });
  await sheet.getByRole("radio", { name: "Month" }).click();
  await sheet.getByRole("button", { name: /^November/ }).click();
  await expect(page).toHaveURL(/p=month/);
  await expect(page.getByRole("group", { name: "Day by day" })).toBeVisible();
});

test("Replay ends on the list it started from, and slides to any day", async ({
  page,
}) => {
  const card = page.getByRole("region", { name: "Where it went" });
  const spent = await show(page).getByRole("button").first().textContent();
  const names = () => card.getByRole("listitem").allTextContents();
  const before = await names();

  await card.getByRole("button", { name: "Replay" }).click();
  const strip = card.getByRole("slider", { name: "Replay" });
  await strip.focus();
  await page.keyboard.press("End");
  const last = await strip.getAttribute("aria-valuemax");
  await expect(strip).toHaveAttribute("aria-valuenow", last!);
  // Everything spent this month, to the rupee.
  const total = /₹[\d,]+\.\d{2}/.exec(spent ?? "")![0];
  await expect(card).toContainText(total);

  await page.keyboard.press("Home");
  await expect(strip).toHaveAttribute("aria-valuenow", "1");
  await expect(card).not.toContainText(total);

  await card.getByRole("button", { name: "Done" }).click();
  await expect(strip).toHaveCount(0);
  expect(await names()).toEqual(before);
});

test("Replay does not start again on coming back to its month", async ({
  page,
}) => {
  const card = page.getByRole("region", { name: "Where it went" });
  const strip = card.getByRole("slider", { name: "Replay" });
  const title = page.getByRole("heading", { level: 1 });
  const month = await title.innerText();

  await card.getByRole("button", { name: "Replay" }).click();
  await expect(strip).toBeVisible();
  await page.getByRole("button", { name: "Previous period" }).click();
  await expect(title).not.toHaveText(month);
  await expect(strip).toHaveCount(0);
  await page.getByRole("button", { name: "Next period" }).click();
  await expect(title).toHaveText(month);
  await expect(card.getByRole("button", { name: "Replay" })).toBeVisible();
  await expect(strip).toHaveCount(0);
});

test("Replay asks again when its first request is lost", async ({ page }) => {
  let asked = 0;
  await page.route("**/api/replay?*", (route) =>
    ++asked === 1 ? route.abort() : route.continue(),
  );
  const card = page.getByRole("region", { name: "Where it went" });
  await card.getByRole("button", { name: "Replay" }).click();
  await expect(card.getByRole("slider", { name: "Replay" })).toBeVisible();
  expect(asked).toBe(2);
});

test("Replay opens on its first day, never on its last", async ({ page }) => {
  const card = page.getByRole("region", { name: "Where it went" });
  await card.getByRole("button", { name: "Replay" }).waitFor();
  // Every day the strip is on, from the moment it is drawn.
  await page.evaluate(() => {
    const seen: number[] = [];
    Object.assign(window, { seen });
    new MutationObserver(() => {
      const strip = document.querySelector(
        '[role=slider][aria-label="Replay"]',
      );
      if (strip) seen.push(Number(strip.getAttribute("aria-valuenow")));
    }).observe(document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["aria-valuenow"],
    });
  });
  await card.getByRole("button", { name: "Replay" }).click();
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, "seen").length))
    .toBeGreaterThan(3);
  const seen = await page.evaluate(
    () => Reflect.get(window, "seen") as number[],
  );
  expect(seen[0]).toBe(1);
  expect(seen).toEqual([...seen].sort((a, b) => a - b));
});
