import { expect, test, type Page } from "@playwright/test";

import { signIn } from "./sign-in";

/** The colour a phone would use: the first tag that fits. */
const bar = (page: Page) =>
  page.evaluate(
    () =>
      [
        ...document.querySelectorAll<HTMLMetaElement>(
          'meta[name="theme-color"]',
        ),
      ].find((tag) => !tag.media || window.matchMedia(tag.media).matches)
        ?.content,
  );

/**
 * Light on this page alone, the way another tab would say it: the theme saved
 * on the demo account is shared, and other suites change it.
 */
const chooseLight = (page: Page) =>
  page.evaluate(() => {
    localStorage.setItem("theme", "light");
    window.dispatchEvent(
      new StorageEvent("storage", { key: "theme", newValue: "light" }),
    );
  });

// A dark phone, so the two themes differ.
test.use({ colorScheme: "dark" });

test("the status bar follows Paisa's theme, not the phone's", async ({
  page,
}) => {
  await signIn(page, "/home");
  await expect(async () => {
    await chooseLight(page);
    expect(await bar(page)).toBe("#f4f3f8");
  }).toPass();

  for (const name of ["Activity", "Insights", "More", "Home"]) {
    await page.getByRole("link", { name, exact: true }).first().click();
    await expect(page).toHaveURL(
      { Activity: /records/, Insights: /analysis/, More: /more/, Home: /home/ }[
        name
      ]!,
    );
    expect(await bar(page)).toBe("#f4f3f8");
  }

  await page
    .getByRole("button", { name: /add record/i })
    .first()
    .click();
  await expect.poll(() => bar(page)).toBe("#6548f0");
  await page.keyboard.press("Escape");
  await expect.poll(() => bar(page)).toBe("#f4f3f8");
});
