import { expect, type Page, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * The six motions that answer a tap. Each is looked for while it runs, and
 * the screen is checked for being right, and plain again, once it is over.
 */

/** Notes every element matching `selector` that is ever added to the page. */
async function watch(page: Page, selector: string) {
  await page.evaluate((wanted) => {
    const seen: string[] = [];
    (window as unknown as { seen: string[] }).seen = seen;
    new MutationObserver((changes) => {
      for (const change of changes) {
        for (const node of change.addedNodes) {
          if (!(node instanceof Element)) continue;
          const found = node.matches(wanted)
            ? node
            : node.querySelector(wanted);
          if (found) seen.push(found.textContent ?? "");
        }
      }
    }).observe(document.body, { childList: true, subtree: true });
  }, selector);
  return () =>
    page.evaluate(() => (window as unknown as { seen: string[] }).seen);
}

/** Last month: on its first days, this one has nothing on it to move. */
async function lastMonth(page: Page) {
  await page
    .getByRole("button", { name: /previous/i })
    .first()
    .click();
  await expect(page).toHaveURL(/\?/);
}

const PICTURE = "main [inert][aria-hidden=true]";

test("a deleted record folds away, and Undo opens it again", async ({
  page,
}) => {
  await signIn(page);
  await lastMonth(page);
  const rows = page.locator("main section[data-day] li");
  await expect(rows.first()).toBeVisible();
  const before = await rows.count();
  const text = await rows.first().innerText();
  const seen = await watch(page, PICTURE);

  await rows.first().getByRole("button").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await expect(page.getByText("Record deleted")).toBeVisible();
  expect(await seen()).toHaveLength(1);
  await expect(page.locator(PICTURE)).toHaveCount(0);

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(rows).toHaveCount(before);
  await expect.poll(() => rows.first().innerText()).toBe(text);
});

test("another month does not fold the old one away", async ({ page }) => {
  await signIn(page);
  const seen = await watch(page, PICTURE);
  await page.getByRole("button", { name: /previous month/i }).click();
  await expect(page).toHaveURL(/m=/);
  await expect(page.locator("main section[data-day]").first()).toBeVisible();
  expect(await seen()).toEqual([]);
});

test("a figure rolls to its new value and is plain text after", async ({
  page,
}) => {
  await signIn(page, "/analysis");
  await lastMonth(page);
  const spent = page.locator("main .amount").first();
  await expect(spent).toBeVisible();
  await expect(page.locator(".roll")).toHaveCount(0);
  const before = await spent.innerText();
  const seen = await watch(page, ".roll");
  await page
    .getByRole("button", { name: /previous/i })
    .first()
    .click();
  await expect.poll(async () => (await seen()).length).toBeGreaterThan(0);
  await expect.poll(() => spent.innerText()).not.toBe(before);
  await expect(page.locator(".roll")).toHaveCount(0);
});

test("the theme spreads out from the choice, and stays", async ({ page }) => {
  await signIn(page, "/settings");
  await page.evaluate(() => {
    const start = document.startViewTransition.bind(document);
    document.startViewTransition = ((change: () => void) => {
      (window as unknown as { wiped: boolean }).wiped = true;
      return start(change);
    }) as typeof document.startViewTransition;
  });
  const appearance = page.getByRole("radiogroup", { name: "Appearance" });
  await appearance.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  expect(
    await page.evaluate(() => (window as unknown as { wiped: boolean }).wiped),
  ).toBe(true);
  await expect(page.locator("html[data-wipe]")).toHaveCount(0);
  // Not saved: leaving puts the old one back.
  await page.getByRole("button", { name: "Discard" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("less motion: nothing folds, rolls or spreads", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await signIn(page);
  await lastMonth(page);
  await expect(page.locator("main section[data-day] li").first()).toBeVisible();
  const rows = page.locator("main section[data-day] li");
  const seen = await watch(page, PICTURE);
  await rows.first().getByRole("button").first().click({ button: "right" });
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("Record deleted")).toHaveCount(0);
  expect(await seen()).toEqual([]);
});

test("a switch stays bright while it saves", async ({ page }) => {
  await signIn(page, "/settings");
  let letGo = () => {};
  const held = new Promise<void>((done) => (letGo = done));
  // Never reaches the server, so nothing of the demo user's changes.
  await page.route("**/settings", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await held;
    await route.abort();
  });
  const knob = page.getByRole("switch", { name: /Haptic feedback/ });
  const was = (await knob.getAttribute("aria-checked"))!;
  await knob.click();
  await expect(knob).not.toHaveAttribute("aria-checked", was);
  await expect(knob).toHaveCSS("opacity", "1");
  await expect(knob).toHaveAttribute("aria-busy", "true");
  letGo();
  await expect(knob).toHaveAttribute("aria-checked", was);
});

test.describe("with a finger", () => {
  test.use({
    viewport: { width: 360, height: 760 },
    hasTouch: true,
    isMobile: true,
  });

  test("a row follows a swipe, and its button stretches with it", async ({
    page,
  }) => {
    await signIn(page);
    await lastMonth(page);
    await expect(
      page.locator("main section[data-day] li").first(),
    ).toBeVisible();
    const row = page.locator("main section[data-day] li").first();
    const button = row.locator("[data-behind] button", { hasText: "Delete" });
    const box = (await row.boundingBox())!;
    const client = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) =>
      client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: x === undefined ? [] : [{ x, y: box.y + box.height / 2 }],
      });
    const label = async () => (await button.locator("span").boundingBox())!;

    await touch("touchStart", 300);
    for (const x of [288, 270, 255]) await touch("touchMove", x);
    await expect.poll(async () => (await label()).width).toBeLessThan(85);
    for (const x of [230, 200, 150]) await touch("touchMove", x);
    // Pulled too far: full size, and in the middle of what is uncovered.
    await expect.poll(async () => (await label()).width).toBe(88);
    const middle = (await label()).x + 44;
    // Uncovered as far as the card's own edge, 16px past the row's figures.
    const edge = box.x + box.width + 16;
    expect(Math.abs(edge - 56 - middle)).toBeLessThanOrEqual(1);
    await touch("touchEnd");

    // Left open, with the button there to tap.
    await expect(row.getByRole("button", { name: "Delete" })).toBeVisible();
  });

  test("one row is open at a time, and closing never opens the other side", async ({
    page,
  }) => {
    await signIn(page);
    await lastMonth(page);
    await expect(
      page.locator("main section[data-day] li").first(),
    ).toBeVisible();
    const rows = page.locator("main section[data-day] li");
    const client = await page.context().newCDPSession(page);
    const swipe = async (index: number, from: number, to: number) => {
      const box = (await rows.nth(index).boundingBox())!;
      const y = box.y + box.height / 2;
      const touch = (type: string, x?: number) =>
        client.send("Input.dispatchTouchEvent", {
          type: type as "touchStart",
          touchPoints: x === undefined ? [] : [{ x, y }],
        });
      await touch("touchStart", from);
      for (let step = 1; step <= 8; step++) {
        await touch("touchMove", from + ((to - from) * step) / 8);
      }
      await touch("touchEnd");
    };
    const open = page.locator("[data-behind] button[aria-hidden=false]");

    await swipe(0, 300, 150);
    await expect(open).toHaveText(["Delete"]);
    await swipe(1, 300, 150);
    await expect(open).toHaveCount(1);
    await expect(rows.nth(1).locator(open)).toHaveCount(1);

    await swipe(1, 120, 320);
    await expect(open).toHaveCount(0);
    await swipe(1, 120, 320);
    await expect(open).toHaveText(["Edit"]);

    await page.mouse.wheel(0, 200);
    await expect(open).toHaveCount(0);
  });
});
