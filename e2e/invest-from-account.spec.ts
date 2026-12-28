import { expect, test } from "@playwright/test";

import { deleteDemoRowsNamed } from "./cleanup";
import { signIn } from "./sign-in";

/*
 * A SIP paid from HDFC: its instalments come out of HDFC, and HDFC's own
 * screen says so. The SIP is removed afterwards, which takes its entries,
 * and with them the change to HDFC's balance, back out.
 */
const SIP = `E2E Paid SIP ${Date.now().toString(36).slice(-5)}`;

test.afterAll(async () => {
  await deleteDemoRowsNamed("E2E Paid", ["investments"]);
});

test("a SIP paid from an account comes out of it", async ({ page }) => {
  await signIn(page);
  await page.goto("/investments");
  await page.waitForFunction(() => {
    const node = document.querySelector("main button");
    return node
      ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
      : false;
  });

  await page.getByRole("button", { name: "New investment" }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("radio", { name: "SIP" }).click();
  await sheet.getByLabel("Name").fill(SIP);
  const amount = sheet.getByLabel("Amount", { exact: true });
  await amount.focus();
  await amount.fill("5000");
  const done = page
    .locator("[data-docked-keypad]")
    .getByRole("button", { name: "Done", exact: true });
  if (await done.isVisible()) await done.click();

  // First instalment two months back: three of them up to today.
  const now = new Date();
  const first = new Date(now.getFullYear(), now.getMonth() - 2, 1);
  const digits = `${String(first.getDate()).padStart(2, "0")}${String(
    first.getMonth() + 1,
  ).padStart(2, "0")}${first.getFullYear()}`;
  await page.locator("#investment-first-date").click();
  const panel = page.getByRole("dialog", {
    name: "First instalment",
    exact: true,
  });
  await panel.getByRole("button", { name: "Type the date" }).click();
  await panel
    .getByLabel("First instalment, as day, month and year")
    .fill(digits);
  await panel.getByRole("button", { name: "Done", exact: true }).click();

  await sheet.locator("#investment-account").click();
  await page.getByRole("option", { name: "HDFC Savings" }).click();
  await sheet.getByRole("button", { name: "Add investment" }).click();
  await page.waitForURL(/\/investments\/[0-9a-f-]+/);

  await page.goto("/accounts");
  await page.getByRole("link", { name: /HDFC Savings/ }).click();
  await page.waitForURL(/\/accounts\/[0-9a-f-]+/);
  const moved = page.getByRole("region", { name: "Lending and investing" });
  await expect(moved.getByText(`Into ${SIP}`)).toHaveCount(3);
});
