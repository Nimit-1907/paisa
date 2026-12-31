import { expect, type Page, test } from "@playwright/test";

import { signIn } from "./sign-in";

/**
 * Home, Activity and Insights answer a tap before the server does: the tab
 * lights up, and the screen's title stands over the shapes of its last look.
 */
const TABS = [
  ["Home", "/home", "/records"],
  ["Activity", "/records", "/home"],
  ["Insights", "/analysis", "/home"],
] as const;

const tab = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name, exact: true });
const over = (page: Page) => page.locator("main [data-at-once]");

async function ready(page: Page) {
  await page.waitForFunction(() => {
    const node = document.querySelector("nav a[href='/more']");
    return node
      ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
      : false;
  });
  await page.waitForLoadState("networkidle");
}

/** What a save does, then a server that says nothing until it is let go. */
async function saveThenHold(page: Page) {
  await page.evaluate(() =>
    (
      window as unknown as { next: { router: { refresh: () => void } } }
    ).next.router.refresh(),
  );
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(600);
  const held: (() => Promise<void>)[] = [];
  let holding = true;
  await page.route(/_rsc=/, async (route) => {
    if (holding) held.push(() => route.continue());
    else await route.continue();
  });
  return async () => {
    holding = false;
    await Promise.all(held.map((go) => go().catch(() => {})));
  };
}

/** Where the cards on top are, to the pixel. */
const cards = (page: Page, inside: string) =>
  page.locator(`${inside} .panel`).evaluateAll((all) =>
    all
      .map((card) => card.getBoundingClientRect())
      .filter((box) => box.height > 50 && box.top < window.innerHeight)
      .map((box) => [box.left, box.top, box.width].map(Math.round).join(" ")),
  );

for (const [name, path, from] of TABS) {
  test(`${name} shows itself before its answer`, async ({ page }) => {
    await signIn(page, path);
    await ready(page);
    // Remembered from having been seen.
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("paisa:shapes")))
      .toContain(`"${path}"`);
    const title = await page.getByRole("heading", { level: 1 }).innerText();
    const under = await page.locator("main header").first().innerText();
    const look = await cards(page, "main");
    expect(look.length).toBeGreaterThan(0);

    await page.goto(from);
    await ready(page);
    const arrive = await saveThenHold(page);
    await tab(page, name).click();
    await expect(over(page)).toBeVisible({ timeout: 1500 });
    await expect(tab(page, name)).toHaveAttribute("aria-current", "page");
    expect(new URL(page.url()).pathname).toBe(from);
    // The same words in the header, and the same cards in the same places.
    await expect(over(page).getByRole("heading", { level: 1 })).toHaveText(
      title,
    );
    expect(await over(page).locator("header").innerText()).toBe(under);
    expect(await cards(page, "main [data-at-once]")).toEqual(
      expect.arrayContaining(look),
    );

    await arrive();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(over(page)).toHaveCount(0);
    await expect(page.locator(".handoff")).toHaveCount(0);
    await expect(page.locator("main > [inert]")).toHaveCount(0);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(title);
  });
}

test("a tab already on the phone opens with no shapes", async ({ page }) => {
  await signIn(page, "/home");
  await ready(page);
  await page.evaluate(() => {
    const seen = window as unknown as { shapes: number };
    seen.shapes = 0;
    new MutationObserver(() => {
      if (document.querySelector("[data-at-once]")) seen.shapes += 1;
    }).observe(document.body, { childList: true, subtree: true });
  });
  await tab(page, "Activity").click();
  await expect(page).toHaveURL(/\/records$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { shapes: number }).shapes),
  ).toBe(0);
});

test("the first time, before anything is remembered", async ({ page }) => {
  await signIn(page, "/home");
  await ready(page);
  const arrive = await saveThenHold(page);
  await page.evaluate(() => localStorage.removeItem("paisa:shapes"));
  await tab(page, "Insights").click();
  await expect(
    over(page).locator("[data-slot='skeleton']").first(),
  ).toBeVisible();
  await arrive();
  await expect(page).toHaveURL(/\/analysis$/);
  await expect(over(page)).toHaveCount(0);
});

test("changing tabs while one is on its way", async ({ page }) => {
  await signIn(page, "/home");
  await ready(page);
  const arrive = await saveThenHold(page);
  const title = over(page).getByRole("heading", { level: 1 });

  await tab(page, "Activity").click();
  await expect(title).toBeVisible();
  await expect(over(page).getByText("Change month")).toBeVisible();
  await tab(page, "Insights").click();
  await expect(over(page).getByText("Change period")).toBeVisible();
  await expect(tab(page, "Insights")).toHaveAttribute("aria-current", "page");

  // And back to the one underneath, which is still there and can be used.
  await tab(page, "Home").click();
  await expect(over(page)).toHaveCount(0);
  await expect(page.locator("main > [inert]")).toHaveCount(0);
  await expect(tab(page, "Home")).toHaveAttribute("aria-current", "page");
  await arrive();
  await expect(page).toHaveURL(/\/home$/);
});

test("the header works before the screen is there", async ({ page }) => {
  await signIn(page, "/home");
  await ready(page);
  const arrive = await saveThenHold(page);
  await tab(page, "Insights").click();
  await over(page)
    .getByRole("link", { name: /Your profile and settings/ })
    .click();
  await expect(page.getByText("demo@example.com")).toBeVisible();
  await expect(tab(page, "More")).toHaveAttribute("aria-current", "page");
  await arrive();
  await expect(page).toHaveURL(/\/more$/);
  await expect(over(page)).toHaveCount(0);
});
