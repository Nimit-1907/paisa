import { expect, type Page, test } from "@playwright/test";

import { signIn } from "./sign-in";

/**
 * More is drawn by the phone the moment it is tapped, whatever the server is
 * doing. Every answer for it is held back here, so what shows is not it.
 */
const HELD = 4000;

test.beforeEach(async ({ page }) => {
  await signIn(page, "/home");
  await page.route(/\/more(\?|$)/, async (route) => {
    await new Promise((done) => setTimeout(done, HELD));
    await route.continue().catch(() => undefined);
  });
  await page.reload();
  await expect(page.getByRole("region", { name: "Recent" })).toBeVisible();
  await page.waitForFunction(() => {
    const node = document.querySelector("nav a[href='/more']");
    return node
      ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
      : false;
  });
});

const tab = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name, exact: true });
const row = (page: Page, name: RegExp) =>
  page.getByRole("main").getByRole("link", { name });

test("More is there before its answer, and stays when that lands", async ({
  page,
}) => {
  await tab(page, "More").click();
  await expect(row(page, /^Budgets/)).toBeVisible({ timeout: 2000 });
  await expect(page.getByText("demo@example.com")).toBeVisible();
  await expect(tab(page, "Home")).not.toHaveAttribute("aria-current");
  await expect(tab(page, "More")).toHaveAttribute("aria-current", "page");
  expect(new URL(page.url()).pathname).toBe("/home");

  // Scrolled before it lands: it carries on from there.
  await page
    .locator("main .overflow-y-auto")
    .evaluate((node) => node.scrollTo(0, 300));
  await expect(page).toHaveURL(/\/more$/, { timeout: 15_000 });
  await expect(row(page, /^Budgets/)).toHaveCount(1);
  await expect
    .poll(() => page.evaluate(() => Math.round(window.scrollY)))
    .toBe(300);

  await page.goBack();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("region", { name: "Recent" })).toBeVisible();
});

test("a row tapped before More lands opens, with no flash of Home", async ({
  page,
}) => {
  await tab(page, "More").click();
  await page.evaluate(() => {
    const seen = window as unknown as { homeAgain: boolean };
    seen.homeAgain = false;
    const main = document.querySelector("main")!;
    new MutationObserver(() => {
      const old = main.querySelector(":scope > div:not([inert])");
      if (location.pathname === "/home" && old?.querySelector("h1")) {
        if (!main.querySelector(".fixed")) seen.homeAgain = true;
      }
    }).observe(main, { subtree: true, childList: true, attributes: true });
  });
  await row(page, /^Budgets/).click();
  await expect(page).toHaveURL(/\/budgets$/);
  await expect(
    page.getByRole("heading", { level: 1, name: "Budgets" }),
  ).toBeVisible();
  await expect(row(page, /^Recurring/)).toHaveCount(0);
  expect(
    await page.evaluate(
      () => (window as unknown as { homeAgain: boolean }).homeAgain,
    ),
  ).toBe(false);
});

test("changing your mind puts the old screen back", async ({ page }) => {
  await tab(page, "More").click();
  await expect(row(page, /^Budgets/)).toBeVisible();
  await tab(page, "Home").click();
  await expect(row(page, /^Budgets/)).toHaveCount(0);
  await expect(tab(page, "Home")).toHaveAttribute("aria-current", "page");

  // And it can be used: nothing was left inert.
  await page
    .getByRole("region", { name: "Recent" })
    .getByRole("link", { name: "All activity" })
    .click();
  await expect(page).toHaveURL(/\/records$/);
});

test("the row of the screen underneath goes back to it", async ({ page }) => {
  await page.goto("/budgets");
  await expect(
    page.getByRole("heading", { level: 1, name: "Budgets" }),
  ).toBeVisible();
  const over = page.locator("main .fixed");
  await expect(async () => {
    await tab(page, "More").click();
    await expect(over).toBeVisible({ timeout: 500 });
  }).toPass();
  await over.getByRole("link", { name: /^Budgets/ }).click();
  await expect(over).toHaveCount(0);
  await expect(page.locator("main > [inert]")).toHaveCount(0);
  await expect(page).toHaveURL(/\/budgets$/);
});

test("an earlier scroll is forgotten when it is opened again", async ({
  page,
}) => {
  await tab(page, "More").click();
  await page
    .locator("main .overflow-y-auto")
    .evaluate((node) => node.scrollTo(0, 300));
  await tab(page, "Home").click();
  await expect(row(page, /^Budgets/)).toHaveCount(0);
  await tab(page, "More").click();
  await expect(page).toHaveURL(/\/more$/, { timeout: 15_000 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});

test("the profile button opens it at once too", async ({ page }) => {
  await page.getByRole("link", { name: /Your profile and settings/ }).click();
  await expect(row(page, /^Budgets/)).toBeVisible({ timeout: 2000 });
});

test("a scroll of another tab's shapes does not move More", async ({
  page,
}) => {
  await page.route(/\/analysis(\?|$)/, async (route) => {
    await new Promise((done) => setTimeout(done, HELD));
    await route.continue().catch(() => undefined);
  });
  await page.reload();
  await expect(page.getByRole("region", { name: "Recent" })).toBeVisible();
  const over = page.locator("main [data-at-once]");
  await expect(async () => {
    await tab(page, "Insights").click();
    await expect(over).toBeVisible({ timeout: 1000 });
  }).toPass();
  const moved = await over.evaluate((node) => {
    // Taller than the screen, as remembered shapes can be on a small phone.
    (node.firstElementChild as HTMLElement).style.minHeight = "2000px";
    node.scrollTo(0, 300);
    return node.scrollTop;
  });
  expect(moved).toBe(300);
  await tab(page, "More").click();
  await expect(page).toHaveURL(/\/more$/, { timeout: 15_000 });
  await page.waitForTimeout(500);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
});
