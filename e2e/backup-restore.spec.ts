import fs from "node:fs";

import { expect, test } from "@playwright/test";

import { demoClient } from "./cleanup";
import { signIn } from "./sign-in";

/*
 * A backup downloads; restored straight back it adds nothing; a record
 * deleted since comes back from it, under its own id. The deleted record
 * is the one the restore puts back, so the demo ends as it began.
 */
test.describe.configure({ mode: "serial" });

test("a backup, and a restore that only adds", async ({ page }) => {
  await signIn(page);
  await page.goto("/export");
  await page.waitForFunction(() => {
    const node = document.querySelector("main button");
    return node
      ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
      : false;
  });

  const backup = page.getByRole("region", { name: "Backup" });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    backup.getByRole("button", { name: "Download backup" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^paisa-backup-\d{4}-\d{2}-\d{2}\.json$/,
  );
  const file = await download.path();
  const doc = JSON.parse(fs.readFileSync(file, "utf8")) as {
    tables: { transactions: { id: string }[] };
  };
  expect(doc.tables.transactions.length).toBeGreaterThan(0);

  async function restore() {
    await page.getByLabel("Backup file").setInputFiles(file);
    const confirm = page.getByRole("dialog", {
      name: "Restore this backup?",
    });
    await expect(confirm).toContainText("Nothing already here is changed");
    await confirm.getByRole("button", { name: "Restore" }).click();
  }

  await restore();
  await expect(
    page.getByText(
      "Nothing was missing: everything in that backup is already here",
    ),
  ).toBeVisible();

  const victim = doc.tables.transactions[0].id;
  const supabase = await demoClient();
  try {
    const removed = await supabase
      .from("transactions")
      .delete()
      .eq("id", victim);
    expect(removed.error).toBeNull();

    await restore();
    await expect(page.getByText("Restored 1 record")).toBeVisible();

    const back = await supabase
      .from("transactions")
      .select("id")
      .eq("id", victim);
    expect(back.data).toHaveLength(1);
  } finally {
    await supabase.auth.signOut({ scope: "local" });
  }
});
