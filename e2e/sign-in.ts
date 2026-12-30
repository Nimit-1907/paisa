import type { Page } from "@playwright/test";

/**
 * The demo user, signed in.
 *
 * Shared by the suites that need screens with records already on them: an
 * empty screen passes every check and proves nothing.
 *
 * The wait is for hydration rather than for the network, the form renders
 * on the server, so it is visible and fillable a moment before React has
 * attached anything that would submit it.
 *
 * The app opens on Home. Most suites are about the record list, so this goes
 * on to it unless told where to stop.
 */
export const DEMO_EMAIL = process.env.E2E_DEMO_EMAIL ?? "demo@example.com";
export const DEMO_PASSWORD = process.env.E2E_DEMO_PASSWORD ?? "password123";

/** Until React is attached: a tap before that only clears the form. */
export async function signInFormReady(page: Page) {
  await page.waitForFunction(() => {
    const node = document.querySelector("button");
    return node
      ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
      : false;
  });
}

export async function signIn(
  page: Page,
  landOn = "/records",
  email = DEMO_EMAIL,
) {
  await page.goto("/login");
  await signInFormReady(page);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await page.waitForURL(/\/home/, { timeout: 60_000 });
  if (landOn !== "/home") await page.goto(landOn);
}
