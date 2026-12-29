import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * Analysis opens on last week: what went out, against a usual week. Put
 * away, it stays away for that week on this device.
 */
test("last week's recap, and putting it away", async ({ page }) => {
  await signIn(page);
  await page.goto("/analysis");

  const recap = page.getByRole("region", { name: "Last week" });
  await expect(recap).toContainText(/last week/);
  await expect(recap).toContainText(/usual/i);

  await recap.getByRole("button", { name: "Hide last week" }).click();
  await expect(recap).toBeHidden();
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Where it went" }),
  ).toBeVisible();
  await expect(page.getByRole("region", { name: "Last week" })).toHaveCount(0);
});
