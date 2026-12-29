import { expect, type Page, test } from "@playwright/test";

import { drawCentredReceipt, drawReceipt, sharePicture } from "./receipt";
import { DEMO_EMAIL, DEMO_PASSWORD, signIn, signInFormReady } from "./sign-in";

test("a shared receipt fills Add Record, and saves nothing by itself", async ({
  page,
  browser,
}) => {
  const uploads: string[] = [];
  await page.context().route("**/share/receive", (route) => {
    uploads.push(route.request().url());
    return route.continue();
  });
  const picture = await drawReceipt(browser);
  await signIn(page);
  await sharePicture(page, picture);

  await expect(page.getByText("Reading your receipt")).toBeVisible();
  const category = page
    .getByRole("group", { name: "Category" })
    .getByRole("button")
    .first();
  const picked = (await category.innerText()).trim();
  await category.click();

  await expect(page.getByLabel("Amount")).toHaveValue("450");
  await expect(page.getByLabel("Note", { exact: true })).toHaveValue(
    "Asha Test Stores",
  );
  await expect(
    page.getByRole("dialog").getByRole("button", { name: picked }).first(),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("dialog")).toContainText("28 Nov");
  await expect(
    page.getByRole("button", { name: /28 Nov.*7:42 pm.*Date and time/i }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/records$/);

  // The picture stayed on the phone, and no copy is left behind.
  expect(uploads).toEqual([]);
  expect(
    await page.evaluate(
      async () => (await (await caches.open("paisa-share")).keys()).length,
    ),
  ).toBe(0);

  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("Asha Test Stores")).toHaveCount(0);
});

test("the receipt sits by the amount, opens larger, and all of it fits a small phone", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 360, height: 640 });
  await signIn(page);
  await sharePicture(page, await drawReceipt(browser));
  await expect(page.getByLabel("Amount")).toHaveValue("450");

  // What the button says until a category is picked.
  const save = page.getByRole("button", { name: "Choose a category" });
  await expect(save).toBeInViewport({ ratio: 1 });
  const overflows = await page
    .getByRole("dialog")
    .evaluate((sheet) =>
      [sheet, ...sheet.querySelectorAll("*")].some(
        (node) =>
          node.scrollHeight > node.clientHeight + 1 &&
          ["auto", "scroll"].includes(getComputedStyle(node).overflowY),
      ),
    );
  expect(overflows).toBe(false);

  const small = page.getByRole("button", { name: "See the receipt" });
  const box = await small.boundingBox();
  expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(
    44,
  );
  await small.click();
  await expect(page.getByRole("img", { name: "Your receipt" })).toBeVisible();
  await page.getByRole("button", { name: "Close receipt" }).click();
  await expect(page.getByLabel("Amount")).toHaveValue("450");

  // One receipt is one record: there is no next one to show it beside.
  await expect(page.getByRole("button", { name: /^Save & new/ })).toHaveCount(
    0,
  );
});

test("a light receipt with a large centred amount is read too", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await sharePicture(page, await drawCentredReceipt(browser));
  await expect(page.getByLabel("Amount")).toHaveValue("12500");
  await expect(page.getByLabel("Note", { exact: true })).toHaveValue(
    "Asha Test Stores",
  );
});

test("a failed payment is not offered as a record", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await sharePicture(
    page,
    await drawReceipt(browser, { status: "Transaction Failed" }),
  );
  await expect(
    page.getByText(
      "This payment did not go through, so there is nothing to add.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("money received opens as income, without an expense category", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await sharePicture(
    page,
    await drawReceipt(browser, {
      label: "Received from",
      account: "Credited to",
      amount: "₹18,000",
    }),
  );
  await page
    .getByRole("group", { name: "Category" })
    .getByRole("button")
    .first()
    .click();
  await expect(page.getByLabel("Amount")).toHaveValue("18000");
  await expect(page.getByRole("radio", { name: "Income" })).toBeChecked();
  await expect(
    page
      .getByRole("dialog")
      .locator('[aria-label="Category"] [aria-pressed="true"]'),
  ).toHaveCount(0);
});

test("a file that is no picture still opens Add Record", async ({ page }) => {
  await signIn(page);
  await sharePicture(page, Buffer.from("not a picture"));
  await expect(
    page.getByText("Could not read that picture. Fill it in yourself"),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("typing it instead is not overwritten when the reading ends", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await sharePicture(page, await drawReceipt(browser));
  await page.getByRole("button", { name: "Enter it myself" }).click();
  await page.getByLabel("Amount").fill("7");
  await page.waitForTimeout(8000);
  await expect(page.getByLabel("Amount")).toHaveValue("7");
});

test("a receipt shared while signed out opens after signing in", async ({
  page,
  browser,
}) => {
  const picture = await drawReceipt(browser);
  await page.goto("/login");
  await sharePicture(page, picture);
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.waitForLoadState("load");
  await signInFormReady(page);
  await page.getByLabel("Email").fill(DEMO_EMAIL);
  await page.getByLabel("Password", { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: /sign in/i }).click();
  await expect(page.getByLabel("Amount")).toHaveValue("450", {
    timeout: 60_000,
  });
});

test("of two receipts shared, the newest is the one read", async ({
  page,
  browser,
}) => {
  const [first, second] = [
    await drawReceipt(browser),
    await drawReceipt(browser, { amount: "₹289.72" }),
  ];
  await page.goto("/login");
  await sharePicture(page, first);
  await expect(page).toHaveURL(/next=/);
  // The first page's own load, or it would pass for the second's.
  await page.waitForLoadState("load");
  const sent = page.waitForEvent("load");
  await sharePicture(page, second);
  await sent;
  expect(
    await page.evaluate(
      async () => (await (await caches.open("paisa-share")).keys()).length,
    ),
  ).toBe(1);
  await signIn(page);
  await page.goto("/share?receipt=1");
  await expect(page.getByLabel("Amount")).toHaveValue("289.72");
});

/** What the browser says of an installed app, which a test cannot install. */
async function asInstalled(page: Page, phone: "android" | "iphone") {
  await page.addInitScript((on) => {
    // The suite runs as an iPhone, which never lists web apps to share to.
    if (on === "android") {
      Object.defineProperty(navigator, "userAgent", {
        get: () => "Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile",
      });
    }
    const real = window.matchMedia.bind(window);
    window.matchMedia = (query) =>
      query === "(display-mode: standalone)"
        ? real("(min-width: 0px)")
        : real(query);
  }, phone);
}

const readerFiles = (page: Page) => {
  const files: string[] = [];
  page.context().on("request", (request) => {
    if (request.url().includes("/ocr/")) files.push(request.url());
  });
  return files;
};

test("the installed app fetches the reader before a receipt needs it, once", async ({
  page,
}) => {
  await asInstalled(page, "android");
  const files = readerFiles(page);
  await signIn(page);
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("paisa.reader")), {
      timeout: 15_000,
    })
    .toBe("7.0.0");
  expect(files.some((url) => url.endsWith("eng.traineddata.gz"))).toBe(true);

  files.length = 0;
  await page.reload();
  await page.waitForTimeout(4000);
  expect(files).toEqual([]);
});

test("an installed app on an iPhone, which receives no shares, fetches nothing", async ({
  page,
}) => {
  await asInstalled(page, "iphone");
  const files = readerFiles(page);
  await signIn(page);
  await page.waitForTimeout(4000);
  expect(files).toEqual([]);
});

test("a browser tab, which receives no shares, fetches nothing", async ({
  page,
}) => {
  const files = readerFiles(page);
  await signIn(page);
  await page.waitForTimeout(4000);
  expect(files).toEqual([]);
});
