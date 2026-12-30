import { type Page, expect, test } from "@playwright/test";

import { anonClient } from "./cleanup";
import { emailedCode, uniqueEmail } from "./mailpit";
import { signInFormReady } from "./sign-in";

/*
 * The three places an emailed code is asked for: signing up, signing in to
 * an account never confirmed, and a forgotten password.
 */
const PASSWORD = "kitchen table 99";
const NEW_PASSWORD = "garden chair 42";

async function open(page: Page, path: string) {
  await page.goto(path);
  await signInFormReady(page);
}

/** A code that is certainly not `code`. */
const wrong = (code: string) => (code[0] === "1" ? "2" : "1") + code.slice(1);

test("a new account, then a forgotten password", async ({ page }) => {
  const email = uniqueEmail();

  await open(page, "/signup");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();

  const code = page.getByLabel("Code");
  await expect(code).toBeFocused();
  await expect(page.getByText(email)).toBeVisible();
  await expect(page.getByRole("button", { name: /^Resend in/ })).toBeDisabled();
  await page.screenshot({ path: test.info().outputPath("code.png") });

  const sent = await emailedCode(email);
  await code.fill(wrong(sent));
  await expect(page.locator("#code-error")).toHaveText(
    "That code is wrong or has expired.",
  );
  // Pasted with a space, as some mail apps copy it.
  await code.fill(`${sent.slice(0, 3)} ${sent.slice(3)}`);
  await page.waitForURL(/\/onboarding/);

  await page.context().clearCookies();
  await open(page, "/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(code).toBeVisible();
  await expect
    .poll(() => emailedCode(email), { message: "a second email" })
    .not.toBe(sent);
  await code.fill(await emailedCode(email));
  await page.waitForURL(/\/reset-password/);

  await page.getByLabel("New password").fill(NEW_PASSWORD);
  await page.getByLabel("Confirm password").fill(NEW_PASSWORD);
  await page.getByRole("button", { name: "Save new password" }).click();
  await page.waitForURL(/\/(home|onboarding)/);

  const { error } = await anonClient().auth.signInWithPassword({
    email,
    password: NEW_PASSWORD,
  });
  expect(error).toBeNull();
});

test("signing in before the email is confirmed asks for a code", async ({
  page,
}) => {
  const email = uniqueEmail();
  const { error } = await anonClient().auth.signUp({
    email,
    password: PASSWORD,
  });
  expect(error).toBeNull();
  const first = await emailedCode(email);
  // Supabase holds a second email back for a second.
  await page.waitForTimeout(1500);

  await open(page, "/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();

  await expect(page.getByLabel("Code")).toBeVisible();
  await expect
    .poll(() => emailedCode(email), { message: "a second email" })
    .not.toBe(first);
  await page.getByLabel("Code").fill(await emailedCode(email));
  await page.waitForURL(/\/(home|onboarding)/);
});
