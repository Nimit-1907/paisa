import { expect, type Page } from "@playwright/test";

export type Theme = "light" | "dark";

/** Runs in the page: keeps the theme's class on it, whatever else is saved. */
function hold(theme: Theme) {
  const held = window as Window & { heldTheme?: Theme };
  const first = held.heldTheme === undefined;
  held.heldTheme = theme;

  const apply = () => {
    const root = document.documentElement;
    const wanted = held.heldTheme!;
    const other = wanted === "dark" ? "light" : "dark";
    if (!root) return;
    // Only when it differs: each write calls the observer again.
    if (root.classList.contains(other)) root.classList.remove(other);
    if (!root.classList.contains(wanted)) root.classList.add(wanted);
    if (root.style.colorScheme !== wanted) root.style.colorScheme = wanted;
  };

  apply();
  if (!first) return;
  new MutationObserver(apply).observe(document, {
    attributes: true,
    attributeFilter: ["class", "style"],
    childList: true,
    subtree: true,
  });
}

/**
 * Shows a tab in one theme: the page it is on, and every one it opens next.
 *
 * `emulateMedia` alone is not enough once signed in. The demo account has a
 * saved theme, and the app puts that above the device's, so a "dark" test
 * looked at light screens and passed. Saving another theme on the account
 * would change it for every suite that shares it, so it is held on the page.
 */
export async function showTheme(page: Page, theme: Theme) {
  await page.emulateMedia({ colorScheme: theme });
  await page.addInitScript(hold, theme);
  await page.evaluate(hold, theme);
  // A colour part way through its transition is in neither theme.
  await page.waitForTimeout(400);
}

/** The page is painted in that theme, so a test of it is about it. */
export async function expectTheme(page: Page, theme: Theme) {
  await expect
    .poll(
      () =>
        page.evaluate(() => {
          const paint = document.createElement("canvas").getContext("2d")!;
          paint.fillStyle = getComputedStyle(document.body).backgroundColor;
          paint.fillRect(0, 0, 1, 1);
          const [red, green, blue] = paint.getImageData(0, 0, 1, 1).data;
          return (red! + green! + blue!) / 3 < 128 ? "dark" : "light";
        }),
      { message: `${page.url()} is painted ${theme}` },
    )
    .toBe(theme);
}
