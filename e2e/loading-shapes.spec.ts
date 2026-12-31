import { expect, type Page, test } from "@playwright/test";

import { signIn } from "./sign-in";

/**
 * The loading shapes are the screen that is coming: its cards in the same
 * places, and one account never opens on the list's.
 */
async function openHeld(page: Page, from: string, link: string) {
  await page.goto(from);
  // On the screen, so that what it opens on has been fetched.
  await page.locator(link).first().scrollIntoViewIfNeeded();
  await page.waitForLoadState("networkidle");
  const held: (() => Promise<void>)[] = [];
  let holding = true;
  await page.route(/_rsc=/, async (route) => {
    if (holding) held.push(() => route.continue());
    else await route.continue();
  });
  await page.locator(link).first().click();
  await expect(page.locator("main [data-handoff]")).toBeVisible();
  return async () => {
    holding = false;
    await Promise.all(held.map((go) => go().catch(() => {})));
    await expect(page.locator("main [data-handoff]")).toHaveCount(0);
    await expect(page.locator(".handoff")).toHaveCount(0);
    await page.unroute(/_rsc=/);
  };
}

/** Where the cards on the screen are, to the pixel. */
const cards = (page: Page) =>
  page.locator("main .panel").evaluateAll((all) =>
    all
      .map((card) => card.getBoundingClientRect())
      .filter((box) => box.height > 60 && box.top < window.innerHeight)
      .map((box) =>
        [box.left, box.top, box.width, box.height].map(Math.round).join(" "),
      ),
  );

for (const [name, from, link] of [
  ["Accounts", "/more", 'main a[href="/accounts"]'],
  ["one account", "/accounts", 'main a[href^="/accounts/"]'],
  ["Recurring", "/more", 'main a[href="/recurring"]'],
  ["Categories", "/more", 'main a[href="/categories"]'],
  ["Export", "/more", 'main a[href="/export"]'],
] as const) {
  test(`${name} loads in its own shape`, async ({ page }) => {
    await signIn(page);

    const arrive = await openHeld(page, from, link);
    if (name === "one account") {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Account",
      );
    }
    await arrive();
    await expect
      .poll(() => page.evaluate(() => localStorage.getItem("paisa:shapes")))
      .toContain(link.split('"')[1]!);

    const arriveAgain = await openHeld(page, from, link);
    const shapes = await cards(page);
    await arriveAgain();
    expect(shapes.length).toBeGreaterThan(0);
    // Every card, in its place. A chosen one is a shape too, but violet, so
    // not among the screen's white ones.
    const real = await cards(page);
    expect(shapes).toEqual(expect.arrayContaining(real));
  });
}

test("remembering a long list measures only what is on the screen", async ({
  page,
}) => {
  await signIn(page);
  const arrive = await openHeld(
    page,
    "/accounts",
    'main a[href^="/accounts/"]',
  );
  await arrive();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("paisa:shapes")))
    .toContain("/accounts/");
  const { lowest, widest, fold, width } = await page.evaluate(() => {
    const { pieces } = JSON.parse(localStorage.getItem("paisa:shapes")!)[
      location.pathname
    ] as { pieces: [string, number, number, number, number, number][] };
    return {
      lowest: Math.max(...pieces.map((piece) => piece[2])),
      widest: Math.max(...pieces.map((piece) => piece[1] + piece[3])),
      fold: window.innerHeight,
      width: window.innerWidth,
    };
  });
  expect(lowest).toBeLessThan(fold);
  expect(widest).toBeLessThanOrEqual(width);
});

test("one account never loads in the shape of another", async ({ page }) => {
  await signIn(page);
  await page.goto("/accounts");
  const links = page.locator('main a[href^="/accounts/"]');
  const [first, second] = await Promise.all(
    [0, 1].map(async (at) => {
      const href = await links.nth(at).getAttribute("href");
      return `main a[href="${href}"]`;
    }),
  );
  // Drawn from memory, and not the shape every account starts with.
  const remembered = page.locator('main [data-handoff] [style*="path("]');

  const arrive = await openHeld(page, "/accounts", first!);
  await expect(remembered).toHaveCount(0);
  await arrive();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("paisa:shapes")))
    .toContain("/accounts/");

  const arriveOther = await openHeld(page, "/accounts", second!);
  await expect(remembered).toHaveCount(0);
  await arriveOther();

  const arriveAgain = await openHeld(page, "/accounts", first!);
  await expect(remembered).toHaveCount(1);
  await arriveAgain();
});

test("a scroll while loading does not move the shapes", async ({ page }) => {
  await signIn(page);
  const link = 'main a[href^="/accounts/"]';
  const arrive = await openHeld(page, "/accounts", link);
  await page.evaluate(() => window.scrollTo(0, 120));
  expect(await page.evaluate(() => window.scrollY)).toBeGreaterThan(40);
  // Back at the top as it lands: a scrolled screen is not remembered at all.
  await page.evaluate(() => {
    new MutationObserver((_, observer) => {
      if (document.querySelector("main [data-handoff]")) return;
      observer.disconnect();
      window.scrollTo(0, 0);
    }).observe(document.querySelector("main")!, {
      childList: true,
      subtree: true,
    });
  });
  await arrive();
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("paisa:shapes")))
    .toContain("/accounts/");
  const shift = await page.evaluate(
    () =>
      JSON.parse(localStorage.getItem("paisa:shapes")!)[location.pathname]
        .shift ?? 0,
  );
  expect(Math.abs(shift)).toBeLessThan(24);
});
