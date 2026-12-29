import { expect, test } from "@playwright/test";

import { demoClient } from "./cleanup";
import { signIn } from "./sign-in";

/*
 * Bank SMS from the phone to a record. A message is posted to the demo
 * user's private link as a forwarding app would; it waits on Activity and
 * in To review, is filled in and approved, and the next one from the same
 * card arrives with its account and category already known. Dismiss has
 * Undo; an OTP and a wrong link are turned away.
 *
 * Every message the test sends is dismissed afterwards and its records
 * deleted, so no other suite meets a "to review" strip.
 */
const STAMP = Date.now().toString().slice(-6);
const PAYEE = `E2e Cafe ${STAMP}`;
// A card of its own each run: Paisa remembers which account a card's last
// four digits mean, so a card from an earlier run would arrive known.
const CARD = STAMP.slice(-4);
const sms = (amount: string, ref: string) =>
  `Rs.${amount} debited from A/c XX${CARD} to VPA e2e.cafe.${STAMP}@icici. UPI Ref ${ref}${STAMP}.`;

test.afterAll(async () => {
  const supabase = await demoClient();
  const dismissed = await supabase
    .from("sms_inbox")
    .update({ status: "dismissed" })
    .eq("status", "pending")
    .like("body", `%e2e.cafe.${STAMP}%`);
  if (dismissed.error)
    throw new Error(`sms cleanup: ${dismissed.error.message}`);
  const deleted = await supabase
    .from("transactions")
    .delete()
    .eq("payee", PAYEE);
  if (deleted.error)
    throw new Error(`record cleanup: ${deleted.error.message}`);
});

test("a forwarded bank SMS waits for review and becomes a record", async ({
  page,
  request,
}) => {
  const supabase = await demoClient();
  const { data: token } = await supabase.rpc("sms_link", {});
  const post = (body: unknown, link = token) =>
    request.post(`/api/sms/${link}`, { data: body });

  // The phone sends one; codes and wrong links are turned away.
  const sent = await post({ from: "VM-HDFCBK", text: sms("180.00", "11") });
  expect(await sent.json()).toMatchObject({ status: "added" });
  expect(
    await (await post({ text: sms("180.00", "11") })).json(),
  ).toMatchObject({
    status: "duplicate",
  });
  expect(
    await (await post({ text: "OTP 482910 for Rs.180.00 at E2E CAFE" })).json(),
  ).toMatchObject({
    status: "ignored",
  });
  expect(
    (await post({ text: sms("1.00", "99") }, "0".repeat(40))).status(),
  ).toBe(404);

  await signIn(page, "/records");
  await expect(
    page.getByRole("link", { name: /payments? to review/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: /payments? to review/ }).click();
  await expect(page.getByRole("heading", { name: "To review" })).toBeVisible();

  // New card, new payee: it asks for the rest.
  const card = page.getByRole("article", { name: PAYEE });
  await expect(card).toContainText(`Account ····${CARD}`);
  await card.getByRole("button", { name: "Fill in" }).click();
  const sheet = page.getByRole("dialog", { name: `Check ${PAYEE}` });
  await sheet.getByRole("button", { name: /Category/ }).click();
  await page
    .getByRole("dialog", { name: "Choose a category" })
    .getByText("Food", { exact: true })
    .click();
  await sheet.getByLabel(/Account/).click();
  await page.getByRole("option").first().click();
  await sheet.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByText(`${PAYEE} added to your records`)).toBeVisible();
  await expect(card).toHaveCount(0);

  const { data: record } = await supabase
    .from("transactions")
    .select("amount, type")
    .eq("payee", PAYEE)
    .single();
  expect(record).toEqual({ amount: 18000, type: "expense" });

  // The next one from that card already knows the account and category.
  await post({ text: sms("240.00", "22") });
  await page.reload();
  const next = page.getByRole("article", { name: PAYEE });
  await expect(next).toContainText("Food");
  await expect(next.getByRole("button", { name: "Approve" })).toBeVisible();

  // Dismiss, and Undo brings it back.
  await next.getByRole("button", { name: "Dismiss" }).click();
  await expect(next).toHaveCount(0);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("article", { name: PAYEE })).toBeVisible();
});

test("what an iPhone Shortcut and a wordy bank send is read", async ({
  request,
}) => {
  const supabase = await demoClient();
  const { data: token } = await supabase.rpc("sms_link", {});
  const link = `/api/sms/${token}`;

  // A Form body, as the setup steps ask for, and a debit that warns of OTPs.
  const form = await request.post(link, {
    multipart: { text: `${sms("71.00", "55")} Never share your OTP.` },
  });
  expect(await form.json()).toMatchObject({ status: "added" });
  const { data: row } = await supabase
    .from("sms_inbox")
    .select("amount, body")
    .eq("ref", `55${STAMP}`)
    .single();
  expect(row).toEqual({
    amount: 7100,
    body: `${sms("71.00", "55")} Never share your OTP.`,
  });

  // Far too long, and saying nothing about its length.
  const long = await request.post(link, { data: "x".repeat(20_000) });
  expect(long.status()).toBe(413);
});

test("a failed approve keeps what was filled in", async ({ page, request }) => {
  const supabase = await demoClient();
  const { data: token } = await supabase.rpc("sms_link", {});
  await request.post(`/api/sms/${token}`, {
    data: { text: sms("88.00", "66") },
  });
  await signIn(page, "/review");
  const card = page
    .getByRole("article", { name: PAYEE })
    .filter({ hasText: "₹88" });
  await card.getByRole("button", { name: /₹88/ }).click();
  const sheet = page.getByRole("dialog", { name: `Check ${PAYEE}` });
  const who = sheet.getByLabel(/Paid to/);
  await who.fill(`${PAYEE} typed`);

  await page.route("**/review", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await sheet.getByRole("button", { name: "Approve" }).click();
  await expect(
    page.getByText("Could not add it. Check your connection"),
  ).toBeVisible();
  await expect(who).toHaveValue(`${PAYEE} typed`);
});

test("a bank SMS shared or pasted into Paisa waits in To review", async ({
  page,
}) => {
  await signIn(page, "/records");

  // Shared from Messages: the share sheet lands on /share with the text.
  await page.goto(`/share?text=${encodeURIComponent(sms("55.00", "33"))}`);
  await page.waitForURL(/\/review$/);
  await expect(page.getByText("Added to To review")).toBeVisible();
  await expect(
    page.getByRole("article", { name: PAYEE }).filter({ hasText: "₹55" }),
  ).toBeVisible();

  // A payment app's receipt, with no account in it, still opens Add Record.
  await page.goto(`/share?text=${encodeURIComponent("Paid ₹75 to E2E Kiosk")}`);
  await page.waitForURL(/\/records/);

  // Pasted, the way on an iPhone or a computer.
  await page.goto("/review");
  await page.getByRole("button", { name: "Paste an SMS" }).click();
  const sheet = page.getByRole("dialog", { name: "Paste a bank SMS" });
  await sheet.getByLabel(/The SMS/).fill(sms("66.00", "44"));
  await sheet.getByRole("button", { name: "Add to To review" }).click();
  await expect(page.getByText("Added to To review")).toBeVisible();
  await expect(
    page.getByRole("article", { name: PAYEE }).filter({ hasText: "₹66" }),
  ).toBeVisible();
});
