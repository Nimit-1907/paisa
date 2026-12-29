import { expect, test } from "@playwright/test";

import { demoClient } from "./cleanup";
import { signIn } from "./sign-in";

/*
 * Picking several records on Records: delete them with one Undo, and move
 * them to another account with one Undo. Every step is undone, so the demo
 * ends as it began; the last check proves it.
 */
test.describe.configure({ mode: "serial" });

test("several records deleted, or moved, with one Undo", async ({ page }) => {
  const supabase = await demoClient();
  const before = await supabase
    .from("transactions")
    .select("id, account_id, payee")
    .order("id");

  try {
    await signIn(page);
    await page.waitForFunction(() => {
      const node = document.querySelector("main button");
      return node
        ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
        : false;
    });

    const start = async () => {
      await page.getByRole("button", { name: /^Filter/ }).click();
      await page.getByRole("button", { name: /^Select several/ }).click();
    };
    await start();
    const rows = page.locator("main li button[aria-pressed]");
    await rows.nth(0).click();
    await rows.nth(1).click();
    await expect(rows.nth(0)).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText("2 selected")).toBeVisible();

    await page
      .getByRole("button", { name: "Delete selected" })
      .click();
    const deletedToast = page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "2 records deleted" });
    await expect(deletedToast).toBeVisible();
    await deletedToast.getByRole("button", { name: "Undo" }).click();
    await expect
      .poll(async () => {
        const now = await supabase.from("transactions").select("id");
        return now.data?.length;
      })
      .toBe(before.data?.length);

    await start();
    await rows.nth(0).click();
    await page.getByRole("button", { name: "Move to another account" }).click();
    const sheet = page.getByRole("dialog", { name: "Move to an account" });
    await sheet.getByRole("radio", { name: "Paytm Wallet" }).click();
    await sheet.getByRole("button", { name: "Move to Paytm Wallet" }).click();
    const movedToast = page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "moved to Paytm Wallet" });
    await expect(movedToast).toBeVisible();
    await movedToast.getByRole("button", { name: "Undo" }).click();

    await expect
      .poll(async () => {
        const now = await supabase
          .from("transactions")
          .select("id, account_id, payee")
          .order("id");
        return JSON.stringify(now.data);
      })
      .toBe(JSON.stringify(before.data));
  } finally {
    await supabase.auth.signOut({ scope: "local" });
  }
});
