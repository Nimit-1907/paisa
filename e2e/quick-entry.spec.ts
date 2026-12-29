import { expect, type Page, test } from "@playwright/test";

import { signIn } from "./sign-in";

const field = (page: Page) => page.getByRole("searchbox");

test("a typed line saves in one tap, and Undo takes it back", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("button", { name: "Search records" }).click();
  await field(page).fill("157 E2E quick chai food cash");

  // It says what will be saved before it is.
  await expect(
    page.getByRole("button", { name: /₹157 E2E quick chai\s*Food, Cash, today/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save", exact: true }).click();

  // Search closes on the month, with the new row in it.
  await expect(field(page)).toHaveCount(0);
  await expect(page.getByText("Saved ₹157 to Food")).toBeVisible();
  await expect(page.getByText("E2E quick chai").first()).toBeVisible();

  // Undo deletes it again, so the demo data is as it was.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText("E2E quick chai")).toHaveCount(0);
});

test("a line with no known category opens Add Record with what it read", async ({
  page,
}) => {
  await signIn(page);
  await page.getByRole("button", { name: "Search records" }).click();
  await field(page).fill("158 zzqx unknown");
  await page.getByRole("button", { name: "Next", exact: true }).click();

  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByLabel("Amount")).toHaveValue("158");
  await expect(page.getByLabel("Note", { exact: true })).toHaveValue(
    "zzqx unknown",
  );
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  // The line is still there to be changed.
  await expect(field(page)).toHaveValue("158 zzqx unknown");
});
