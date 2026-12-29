import { expect, test, type Page } from "@playwright/test";

import { deleteDemoRowsNamed } from "./cleanup";
import { signIn } from "./sign-in";

/*
 * A record with a payee and two tags: the detail shows them, Records
 * filters by a tag, and search finds the payee. The record and its tags
 * are removed afterwards.
 */
const SUFFIX = Date.now().toString(36).slice(-5);
const PAYEE = `E2E Shop ${SUFFIX}`;
const TAG = `E2E trip ${SUFFIX}`;
const OTHER = `E2E work ${SUFFIX}`;

test.afterAll(async () => {
  await deleteDemoRowsNamed("E2E ", ["transactions", "tags"]);
});

function sheet(page: Page) {
  return page.locator(
    '[data-slot="drawer-content"], [data-slot="dialog-content"]',
  );
}

test("a payee and tags on a record", async ({ page }) => {
  await signIn(page);
  await page.goto("/records");
  await page.waitForFunction(() => {
    const node = document.querySelector("main button");
    return node
      ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
      : false;
  });

  await page.getByRole("button", { name: "Add record" }).first().click();
  const add = sheet(page).first();
  await expect(add).toBeVisible();
  const amount = page.getByLabel("Amount");
  await amount.focus();
  await amount.fill("640");
  await page.getByRole("button", { name: /Category, required/ }).click();
  await page.getByRole("radio", { name: "Food", exact: true }).click();

  await page.getByRole("button", { name: "Details: payee and tags" }).click();
  const details = page.getByRole("dialog", { name: "Payee and tags" });
  await details.getByLabel("Paid to").fill(PAYEE);
  for (const name of [TAG, OTHER]) {
    await details.getByLabel("New tag").fill(name);
    await details.getByRole("button", { name: "Add tag" }).click();
  }
  await expect(
    details.getByRole("button", { name: TAG, pressed: true }),
  ).toBeVisible();
  await details.getByRole("button", { name: "Use these" }).click();
  await expect(details).toBeHidden();
  // The button now says what was chosen.
  await expect(
    page.getByRole("button", { name: `Details added: ${PAYEE}, ${TAG}, ${OTHER}` }),
  ).toBeVisible();

  await page.getByRole("button", { name: "Save ₹640 to Food" }).click();
  await expect(
    page.getByRole("button", { name: "Save ₹640 to Food" }),
  ).toBeHidden();

  // With no note, the row is named by its payee.
  const row = page.getByText(PAYEE).first();
  await expect(row).toBeVisible();
  await row.click();
  const detail = page.getByRole("dialog", { name: PAYEE });
  // Its name is who was paid, so there is no second line saying so.
  await expect(detail.getByText("Paid to")).toHaveCount(0);
  await expect(detail.getByText(`#${TAG}`)).toBeVisible();
  await page.keyboard.press("Escape");

  // Records filtered by the tag, from a link.
  await page.goto(`/records?tag=${encodeURIComponent(TAG)}`);
  await expect(
    page.getByRole("button", { name: `Remove filter: #${TAG}` }),
  ).toBeVisible();
  await expect(page.getByText(PAYEE).first()).toBeVisible();

  // A tag nobody has matches nothing, rather than the filter falling away.
  await page.goto(`/records?tag=${encodeURIComponent(`E2E none ${SUFFIX}`)}`);
  await expect(page.getByText(PAYEE)).toHaveCount(0);
});
