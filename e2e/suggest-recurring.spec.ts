import { expect, test } from "@playwright/test";

import { deleteDemoRows } from "./cleanup";
import { signIn } from "./sign-in";

/*
 * The demo account adds its gym and its broadband by hand every month.
 * Recurring offers both: one is put away for good, the other becomes a
 * rule. Both are undone afterwards, so the demo offers them again.
 */
test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await deleteDemoRows([
    {
      table: "recurring_suggestion_dismissals",
      column: "key",
      pattern: "%gym membership",
    },
    {
      table: "recurring_rules",
      column: "note",
      pattern: "Broadband, ACT Fibernet",
    },
  ]);
});

test("records that repeat are offered as rules", async ({ page }) => {
  await signIn(page);
  await page.goto("/recurring");
  await page.waitForFunction(() => {
    const node = document.querySelector("main button");
    return node
      ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
      : false;
  });

  const offers = page.getByRole("region", { name: "Looks like it repeats" });
  // The rules come first, and the way to add one is on their heading.
  await expect(
    page
      .getByRole("region", { name: "Due soon" })
      .getByRole("button", { name: "New recurring" }),
  ).toBeVisible();
  await expect(page.locator("main section[aria-label]").last()).toHaveAttribute(
    "aria-label",
    /Looks like it repeats|Paused/,
  );

  const gym = offers
    .getByRole("listitem")
    .filter({ hasText: "Gym membership" });
  await expect(gym).toContainText("Monthly, added 3 times");

  // The row hides at once and the dismissal saves behind it: wait for the
  // save to answer before reloading, or the reload can beat it.
  const saved = page.waitForResponse(
    (response) =>
      response.request().method() === "POST" &&
      response.request().headers()["next-action"] !== undefined,
  );
  await gym.getByRole("button", { name: "Not a repeat" }).click();
  await expect(gym).toHaveCount(0);
  await saved;
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Looks like it repeats" }),
  ).not.toContainText("Gym membership");

  const broadband = offers
    .getByRole("listitem")
    .filter({ hasText: "Broadband, ACT Fibernet" });
  await broadband.getByRole("button", { name: "Make it recurring" }).click();
  const sheet = page.getByRole("dialog", { name: "New recurring" });
  await expect(sheet.getByLabel("Note")).toHaveValue("Broadband, ACT Fibernet");
  await sheet.getByRole("button", { name: "Add recurring" }).click();
  await expect(sheet).toBeHidden();

  // Now a rule, and no longer an offer.
  await expect(
    page.getByRole("region", { name: "Looks like it repeats" }),
  ).not.toContainText("Broadband");
  await expect(page.getByText("Broadband, ACT Fibernet").first()).toBeVisible();
});
