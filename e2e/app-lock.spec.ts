import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import { demoClient } from "./cleanup";
import { drawReceipt, sharePicture } from "./receipt";
import { signIn } from "./sign-in";
import { expectTheme, showTheme } from "./theme";

/*
 * App lock on the demo user: turned on in Settings, asked for in a new tab,
 * a wrong PIN counted once, the right one opens, and five idle minutes lock
 * it again so that a reload never renders the page. The lock is removed
 * afterwards whatever happened, or every other suite would meet it.
 */
const PIN = "2468";

async function removeLock() {
  const supabase = await demoClient();
  // A fresh sign-in may remove the PIN without the old one.
  const { error } = await supabase.rpc("remove_app_pin", {});
  if (error) throw new Error(`app lock cleanup: ${error.message}`);
}

async function turnOnLock(page: Page) {
  await signIn(page, "/settings");

  await page.getByRole("button", { name: "Turn on" }).click();
  await page.getByLabel("PIN", { exact: true }).fill(PIN);
  await page.getByLabel("Repeat the PIN").fill(PIN);
  await page.getByRole("button", { name: "Turn on app lock" }).click();
  await expect(page.getByText(/Your 4-digit PIN is asked for/)).toBeVisible();
}

/** With taps, as on a phone: the pad has to answer them. */
async function tapPin(page: Page) {
  for (const digit of PIN) {
    await page
      .getByRole("group", { name: "PIN keypad" })
      .getByRole("button", { name: digit, exact: true })
      .click({ timeout: 5000 });
  }
  await expect(page.getByText("Paisa is locked")).toBeHidden();
}

test.beforeEach(removeLock);
test.afterAll(removeLock);

test("the app lock asks for the PIN and locks itself when idle", async ({
  page,
  context,
}) => {
  await turnOnLock(page);

  // A new tab asks, even though this browser is unlocked.
  const tab = await context.newPage();
  await tab.clock.install();
  await tab.goto("/home");
  await expect(tab.getByText("Paisa is locked")).toBeVisible();

  // The lock screen itself, in both themes.
  for (const theme of ["light", "dark"] as const) {
    await showTheme(tab, theme);
    await expectTheme(tab, theme);
    const results = await new AxeBuilder({ page: tab })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    expect(
      results.violations.map((violation) => violation.id),
      `lock screen in ${theme} mode`,
    ).toEqual([]);
  }

  // One wrong PIN is one try.
  for (const digit of "1111") {
    await tab.getByRole("button", { name: digit, exact: true }).click();
  }
  await expect(tab.getByText("Wrong PIN. 4 tries left.")).toBeVisible();

  await tab.keyboard.type(PIN);
  await expect(tab.getByText("Paisa is locked")).toBeHidden();
  await expect(tab.getByRole("navigation").first()).toBeVisible();

  // Five idle minutes: covered, and the server agrees.
  await tab.clock.fastForward("05:30");
  await expect(tab.getByText("Paisa is locked")).toBeVisible();

  // Told as the cover comes down, so it can be a moment behind it.
  await expect
    .poll(async () => (await tab.request.get("/api/backup")).status(), {
      timeout: 3000,
    })
    .toBe(423);
  const replay = "/api/replay?from=2026-12-01&to=2026-12-31&kind=expense";
  expect((await tab.request.get(replay)).ok()).toBe(false);

  await tab.reload();
  await expect(tab.getByText("Paisa is locked")).toBeVisible();
  // The page under it was never rendered.
  await expect(tab.locator("#main")).toHaveCount(0);

  await tab.keyboard.type(PIN);
  await expect(tab.locator("#main")).toBeVisible();
});

test("a shared receipt waits behind the lock, and is read after the PIN", async ({
  page,
  context,
  browser,
}) => {
  await turnOnLock(page);
  const picture = await drawReceipt(browser);

  const tab = await context.newPage();
  await tab.goto("/home");
  await expect(tab.getByText("Paisa is locked")).toBeVisible();
  await sharePicture(tab, picture);
  await tab.waitForURL(/\/share\?receipt=\d+/);
  await expect(tab.getByText("Paisa is locked")).toBeVisible();

  // Given time to take the picture, it has not.
  await tab.waitForTimeout(2000);
  expect(
    await tab.evaluate(
      async () => (await (await caches.open("paisa-share")).keys()).length,
    ),
  ).toBe(1);

  await tapPin(tab);
  await expect(tab.getByLabel("Amount")).toHaveValue("450", { timeout: 15000 });
});
