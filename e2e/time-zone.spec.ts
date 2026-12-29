import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

/*
 * The demo profile is on India time. A phone in Dubai is offered its own
 * zone on Records; Keep is remembered on that device, and Use switches the
 * profile. The last test puts the profile back from an Indian phone, so the
 * file ends where it began.
 *
 * Serial: the tests change the demo profile in turn, and the last one puts
 * back what the second changed.
 */
test.describe.configure({ mode: "serial" });

test.describe("on a phone in Dubai", () => {
  test.use({ timezoneId: "Asia/Dubai" });

  test("Keep hides the offer, and it stays hidden on this device", async ({
    page,
  }) => {
    await signIn(page);
    const banner = page.getByRole("region", { name: "Time zone" });
    await expect(banner).toContainText("This device is on Dubai time");

    await banner.getByRole("button", { name: "Keep Kolkata" }).click();
    await expect(banner).toHaveCount(0);

    await page.reload();
    await expect(page.getByRole("heading", { level: 1, name: /^[A-Z][a-z]+$/ })).toBeVisible();
    await expect(banner).toHaveCount(0);
  });

  test("Use Dubai moves the profile to Dubai time", async ({ page }) => {
    await signIn(page);
    const banner = page.getByRole("region", { name: "Time zone" });
    await banner.getByRole("button", { name: "Use Dubai" }).click();
    await expect(page.getByText("Records now follow Dubai time")).toBeVisible();
    await expect(banner).toHaveCount(0);

    await page.goto("/settings");
    await expect(page.locator("#time-zone")).toContainText("Dubai");
  });
});

test.describe("back on a phone in India", () => {
  test.use({ timezoneId: "Asia/Kolkata" });

  test("is offered India time again, and takes it", async ({ page }) => {
    await signIn(page);
    const banner = page.getByRole("region", { name: "Time zone" });
    await banner.getByRole("button", { name: "Use Kolkata" }).click();
    await expect(banner).toHaveCount(0);
  });
});
