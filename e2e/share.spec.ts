import { expect, test } from "@playwright/test";

import { signIn } from "./sign-in";

test("the install manifest offers Paisa as a share target", async ({
  request,
}) => {
  const manifest = await (await request.get("/manifest.webmanifest")).json();
  expect(manifest.share_target).toMatchObject({
    action: "/share/receive",
    method: "POST",
    enctype: "multipart/form-data",
    params: { files: [{ name: "receipt", accept: ["image/*"] }] },
  });
});

test("without the worker, text goes on and a picture is asked for again", async ({
  request,
}) => {
  const text = await request.post("/share/receive", {
    multipart: { text: "Paid ₹120 to E2E" },
    maxRedirects: 0,
  });
  expect(text.status()).toBe(303);
  expect(text.headers().location).toMatch(/\/share\?text=Paid/);

  const picture = await request.post("/share/receive", {
    multipart: {
      receipt: {
        name: "r.png",
        mimeType: "image/png",
        buffer: Buffer.from("x"),
      },
    },
    maxRedirects: 0,
  });
  expect(picture.status()).toBe(303);
  expect(picture.headers().location).toMatch(/\/share\?again=1$/);
});

test("the worker receives shares and keeps no pages", async ({ page }) => {
  await signIn(page);
  const kept = await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    await fetch("/records");
    return caches.keys();
  });
  expect(kept.filter((name) => name !== "paisa-share")).toEqual([]);
});

test("a shared payment opens Add Record filled in, and saves nothing by itself", async ({
  page,
}) => {
  await signIn(page);
  await page.goto(
    `/share?text=${encodeURIComponent("You paid ₹450 to E2E Share Payee")}`,
  );

  // Over Records, with the share's own URL gone.
  await expect(page).toHaveURL(/\/records$/);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByLabel("Amount")).toHaveValue("450");
  await expect(page.getByLabel("Note", { exact: true })).toHaveValue(
    "E2E Share Payee",
  );

  // Untouched, it closes without asking, and nothing was saved.
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByText("Your entry is kept")).toHaveCount(0);
  await expect(page.getByText("E2E Share Payee")).toHaveCount(0);
});

test("a repeated field in the share is read, not an error", async ({
  page,
}) => {
  await signIn(page);
  await page.goto("/share?text=Paid&text=%E2%82%B9120%20to%20E2E%20Repeat");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByLabel("Amount")).toHaveValue("120");
  await page.getByRole("button", { name: "Cancel" }).click();
});

test("a record already open does not lose a shared payment", async ({
  page,
}) => {
  await signIn(page);
  // A bank's SMS is sent for review first. Held until Add Record is open,
  // and then lost, it comes back as a payment to add.
  let drop = () => {};
  const held = new Promise<void>((resolve) => (drop = resolve));
  await page.route(/\/share\?/, async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await held;
    await route.abort();
  });
  const sms = "Rs.731.00 debited from HDFC Bank A/c XX4321 to E2E SHARE";
  await page.goto(`/share?text=${encodeURIComponent(sms)}`);
  await expect(page.getByText("Adding the SMS for review…")).toBeVisible();
  await page.getByRole("button", { name: "Add record" }).click();
  await page.getByLabel("Amount").fill("7");
  drop();
  await expect(
    page.getByText("Payment ready. Close this to add it"),
  ).toBeVisible();
  await expect(page.getByLabel("Amount")).toHaveValue("7");

  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Your payment is ready")).toBeVisible();
  await page.getByRole("button", { name: "Add it" }).click();
  await expect(page.getByLabel("Amount")).toHaveValue("731");
});
