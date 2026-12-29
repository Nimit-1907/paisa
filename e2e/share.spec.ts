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
