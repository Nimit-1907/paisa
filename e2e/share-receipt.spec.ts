import { expect, type Page, test } from "@playwright/test";

import { anonClient, deleteDemoRows, demoClient } from "./cleanup";
import { emailedCode } from "./mailpit";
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

  // What the button says until the rest is picked.
  const save = page.getByRole("button", { name: /^Choose an? \w+$/ });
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

test("a new card is asked about once, then its receipts pick everything", async ({
  page,
  browser,
}) => {
  const bank = "E2E receipt bank";
  const shop = "Zed Test Traders";
  const tidy = () =>
    deleteDemoRows([
      { table: "transactions", column: "note", pattern: shop },
      // What was learnt about its digits goes with the account.
      { table: "accounts", column: "name", pattern: bank },
    ]);
  await tidy();
  try {
    const supabase = await demoClient();
    const { data: user } = await supabase.auth.getUser();
    const { error } = await supabase
      .from("accounts")
      .insert({ user_id: user.user!.id, name: bank, type: "bank" });
    expect(error).toBeNull();

    const receipt = { name: shop, digits: "7310" };
    const dialog = page.getByRole("dialog");
    await signIn(page);
    await sharePicture(page, await drawReceipt(browser, receipt));
    await expect(page.getByLabel("Amount")).toHaveValue("450");
    await expect(page.getByText("Which account is ····7310?")).toBeVisible();
    await page.getByRole("button", { name: "Choose an account" }).click();
    await expect(dialog.getByText("Choose an account.")).toBeVisible();

    await dialog.locator("#account").click();
    await page.getByRole("dialog").last().getByText(bank).click();
    await dialog.getByRole("button", { name: "Food", exact: true }).click();
    const saved = page.waitForResponse(
      (response) =>
        response.request().method() === "POST" &&
        (response.request().postData() ?? "").includes("7310"),
    );
    await page.getByRole("button", { name: "Save ₹450 to Food" }).click();
    await expect(dialog).toHaveCount(0);
    await saved;

    // The same shop and card again: nothing left to choose.
    await sharePicture(
      page,
      await drawReceipt(browser, {
        ...receipt,
        amount: "₹289.72",
        when: "09:05 am on 27 Nov 2026",
      }),
    );
    await expect(
      page.getByRole("button", { name: "Save ₹289.72 to Food" }),
    ).toBeVisible();
    await expect(dialog.locator("#account")).toContainText(bank);
    await expect(
      page.getByRole("button", { name: /27 Nov.*9:05 am.*Date and time/i }),
    ).toBeVisible();
  } finally {
    await tidy();
  }
});

test("a bank Paisa cannot place is asked about, not guessed", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await sharePicture(page, await drawReceipt(browser, { bank: "IDBI Bank" }));
  await expect(page.getByLabel("Amount")).toHaveValue("450");
  await expect(page.getByText("Which IDBI account was it?")).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Choose an account" }),
  ).toBeVisible();
});

test("a well-known shop has its category the first time", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await sharePicture(
    page,
    await drawReceipt(browser, { name: "Rapido Test Rides", digits: "7311" }),
  );
  await expect(page.getByLabel("Amount")).toHaveValue("450");
  await expect(
    page
      .getByRole("dialog")
      .getByRole("button", { name: "Transport", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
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
  const newest = new URL(page.url()).searchParams.get("next") ?? "";
  expect(
    await page.evaluate(
      async () => (await (await caches.open("paisa-share")).keys()).length,
    ),
  ).toBe(1);
  await signIn(page);
  await page.goto(newest);
  await expect(page.getByLabel("Amount")).toHaveValue("289.72");
});

test("a second receipt shared while the first is taken is not lost", async ({
  page,
  browser,
}) => {
  await signIn(page);
  // The first page is slow to take its picture, so the second lands meanwhile.
  await page.addInitScript(() => {
    const blob = Response.prototype.blob;
    Response.prototype.blob = async function () {
      document.documentElement.dataset.taking = "yes";
      await new Promise((resolve) => setTimeout(resolve, 2500));
      return blob.call(this);
    };
  });
  const [first, second] = [
    await drawReceipt(browser),
    await drawReceipt(browser, { amount: "₹289.72" }),
  ];
  await sharePicture(page, first);
  await expect(page.locator("html")).toHaveAttribute("data-taking", "yes");
  const landing = await page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const body = new FormData();
    body.set("receipt", new File([bytes], "r.png", { type: "image/png" }));
    return (await fetch("/share/receive", { method: "POST", body })).url;
  }, second.toString("base64"));
  // The first one has been taken by now, and tidied up after.
  await expect(page.locator('img[src^="blob:"]')).toBeVisible();
  await page.goto(landing);
  await expect(page.getByLabel("Amount")).toHaveValue("289.72");
});

test("adding a record while a receipt is read loses neither", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await sharePicture(page, await drawReceipt(browser));
  await expect(page.getByText("Reading your receipt")).toBeVisible();
  await page.getByRole("button", { name: "Add record" }).click();
  await page.getByLabel("Amount").fill("7");
  await expect(
    page.getByText("Receipt read. Close this to add it"),
  ).toBeVisible();
  await expect(page.getByLabel("Amount")).toHaveValue("7");
  await expect(
    page.getByRole("button", { name: "See the receipt" }),
  ).toHaveCount(0);

  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Your receipt is ready")).toBeVisible();
  // What was typed is still offered too.
  await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
  await page.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByLabel("Amount")).toHaveValue("450");
  await expect(
    page.getByRole("button", { name: "See the receipt" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/records$/);
});

test("a date that cannot be right is said, not swapped for today", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await sharePicture(
    page,
    await drawReceipt(browser, { when: "07:42 pm on 28 Nov 2031" }),
  );
  await expect(page.getByLabel("Amount")).toHaveValue("450");
  await expect(
    page.getByText("Could not read the date, so it is set to now"),
  ).toBeVisible();
});

test("a phone that will not hand the picture over is said so", async ({
  page,
  browser,
}) => {
  await signIn(page);
  await page.addInitScript(() => {
    CacheStorage.prototype.open = () => Promise.reject(new Error("storage"));
  });
  await sharePicture(page, await drawReceipt(browser));
  await expect(page.getByText("Share it again")).toBeVisible();
});

test.describe("with no account to save to", () => {
  const EMAIL = "e2e-no-account@example.com";
  const forget = async () => {
    const user = anonClient();
    const { error } = await user.auth.signInWithPassword({
      email: EMAIL,
      password: DEMO_PASSWORD,
    });
    if (!error) await user.rpc("delete_own_account");
  };

  test.beforeAll(async () => {
    await forget();
    const user = anonClient();
    const signedUp = await user.auth.signUp({
      email: EMAIL,
      password: DEMO_PASSWORD,
    });
    expect(signedUp.error).toBeNull();
    const confirmed = await user.auth.verifyOtp({
      email: EMAIL,
      token: await emailedCode(EMAIL),
      type: "email",
    });
    expect(confirmed.error).toBeNull();
    const id = confirmed.data.user!.id;
    const named = await user
      .from("profiles")
      .update({ display_name: "Noor" })
      .eq("id", id);
    expect(named.error).toBeNull();
    const archived = await user
      .from("accounts")
      .update({ archived: true })
      .eq("user_id", id);
    expect(archived.error).toBeNull();
  });
  test.afterAll(forget);

  test("a shared receipt or text asks for an account first", async ({
    page,
    browser,
  }) => {
    await signIn(page, "/home", EMAIL);
    await sharePicture(page, await drawReceipt(browser));
    await expect(page.getByText("Add an account first")).toBeVisible();
    // Still, once the picture has been read behind it.
    await page.waitForTimeout(12_000);
    await expect(page).toHaveURL(/\/share/);
    await expect(page.getByText("Add an account first")).toBeVisible();
    await page.goto("/share?text=Paid%20Rs%20120%20to%20E2E");
    await expect(page.getByText("Add an account first")).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("link", { name: "Go to Accounts" }).click();
    await expect(page).toHaveURL(/\/accounts$/);
  });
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
