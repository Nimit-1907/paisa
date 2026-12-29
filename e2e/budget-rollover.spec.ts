import { expect, test } from "@playwright/test";

import { demoClient } from "./cleanup";
import { signIn } from "./sign-in";

/*
 * Last month's Food budget set to roll over: this month's Food row says
 * what came across. The switch is turned back off afterwards.
 */
function monthKey(offset: number) {
  const now = new Date();
  const date = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

test.afterAll(async () => {
  const supabase = await demoClient();
  const { error } = await supabase
    .from("budgets")
    .update({ rollover: false })
    .eq("rollover", true);
  await supabase.auth.signOut({ scope: "local" });
  // Loud: a Food budget left rolling shifts every later budget spec.
  if (error)
    throw new Error(`cleanup: rollover reset failed: ${error.message}`);
});

test("a budget that rolls over moves next month's limit", async ({ page }) => {
  await signIn(page);

  await page.goto(`/budgets?m=${monthKey(-1)}`);
  await page.waitForFunction(() => {
    const node = document.querySelector("main button");
    return node
      ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
      : false;
  });
  await page.getByRole("button", { name: /^Food/ }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByLabel("Roll over what is left").check();
  const done = page
    .locator("[data-docked-keypad]")
    .getByRole("button", { name: "Done", exact: true });
  if (await done.isVisible()) await done.click();
  await sheet.getByRole("button", { name: "Save budget" }).click();
  await expect(sheet).toBeHidden();

  await page.goto(`/budgets?m=${monthKey(0)}`);
  await expect(page.getByRole("button", { name: /^Food/ })).toContainText(
    /rolled over|carried over from overspending/,
  );
});
