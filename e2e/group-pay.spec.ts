import { expect, type Page, test } from "@playwright/test";

import { deleteDemoRows, demoClient } from "./cleanup";
import { uniqueEmail } from "./mailpit";
import { makePerson } from "./person";
import { signIn } from "./sign-in";
import { expectTheme, showTheme } from "./theme";
import { violationsOn } from "./violations";

/*
 * Paying back. The demo user is Asha on the screen; Ben is a second person,
 * who acts through the database as his own phone would. A payment counts
 * only once whoever got it says so.
 */
const GROUP = `E2E Pay ${Date.now().toString(36).slice(-5)}`;
const today = new Date().toLocaleDateString("en-CA", {
  timeZone: "Asia/Kolkata",
});
let ben: Awaited<ReturnType<typeof makePerson>>;

test.use({ viewport: { width: 360, height: 640 } });

test.beforeAll(async () => {
  ben = await makePerson(uniqueEmail(), "password123", "Ben");
});

test.afterAll(async () => {
  // Each deletes the groups they look after; one failing stops nothing else.
  const failed: string[] = [];
  for (const person of [ben, await demoClient()]) {
    const { data: me } = await person.auth.getUser();
    const { data, error } = await person
      .from("split_groups")
      .select("id")
      .eq("user_id", me.user!.id)
      .like("name", `${GROUP}%`);
    if (error) failed.push(error.message);
    for (const { id } of data ?? []) {
      const gone = await person.rpc("delete_split_group", { p_group: id });
      if (gone.error) failed.push(gone.error.message);
    }
  }
  await deleteDemoRows([
    { table: "transactions", column: "note", pattern: `%${GROUP}%` },
    { table: "debt_movements", column: "note", pattern: `%${GROUP}%` },
  ]);
  if (failed.length) throw new Error(`group cleanup: ${failed.join(", ")}`);
});

type Person = typeof ben;

/**
 * Asha, Ben and Chitra; `payer` paid 900 for all three. Asha keeps the group
 * and Ben joins it, unless others are given.
 */
async function makeGroup(
  name: string,
  payer: "Asha" | "Ben",
  people?: { keeper: [string, Person]; joining: [string, Person][] },
) {
  const demo = await demoClient();
  const { keeper, joining } = people ?? {
    keeper: ["Asha", demo],
    joining: [["Ben", ben]],
  };
  const [keeperName, keeping] = keeper;
  const { data: groupId, error } = await keeping.rpc("create_split_group", {
    p_name: `${GROUP} ${name}`,
    p_my_name: keeperName,
    p_names: ["Asha", "Ben", "Chitra"].filter((each) => each !== keeperName),
  });
  if (error) throw new Error(error.message);
  const { data: group, error: unread } = await keeping
    .from("split_groups")
    .select("invite_token, members:split_members(id, name)")
    .eq("id", groupId)
    .single();
  if (unread) throw new Error(unread.message);
  const idOf = (who: string) =>
    group.members.find((member) => member.name === who)!.id;
  for (const [who, person] of joining) {
    const joined = await person.rpc("join_split_group", {
      p_token: group.invite_token,
      p_member: idOf(who),
    });
    if (joined.error) throw new Error(joined.error.message);
  }
  const bill = await ben.rpc("add_split_bill", {
    p_group: groupId,
    p_note: "Dinner",
    p_amount: 90000,
    p_spent_on: today,
    p_paid_by: idOf(payer),
    p_split: "equal",
    p_shares: group.members.map((member) => ({ member_id: member.id })),
  });
  if (bill.error) throw new Error(bill.error.message);

  /** Recorded by Ben, unless somebody else is given. */
  async function pay(from: string, to: string, amount: number, by = ben) {
    const paid = await by.rpc("settle_split", {
      p_group: groupId,
      p_from: idOf(from),
      p_to: idOf(to),
      p_amount: amount,
      p_settled_on: today,
    });
    if (paid.error) throw new Error(paid.error.message);
    return paid.data;
  }
  async function states() {
    const { data, error: failed } = await ben
      .from("split_settlements")
      .select("state")
      .eq("group_id", groupId);
    if (failed) throw new Error(failed.message);
    return data.map((row) => row.state);
  }
  return { demo, groupId, pay, states };
}

async function noSideScroll(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - window.innerWidth,
    ),
  ).toBeLessThanOrEqual(0);
}

const row = (page: Page, text: string) =>
  page.getByRole("listitem").filter({ hasText: text });

test("money somebody says they paid is yours to confirm", async ({ page }) => {
  const { demo, groupId, pay, states } = await makeGroup("in", "Asha");
  await pay("Ben", "Asha", 30000);

  // The list of groups says so.
  await signIn(page, "/groups");
  await expect(row(page, `${GROUP} in`)).toContainText("1 payment to confirm");
  await page.goto(`/groups/${groupId}`);

  // It is asked about, is in no balance, and is not suggested again.
  await expect(page.getByText("Ben says they paid you")).toBeVisible();
  await expect(page.getByText("₹600").first()).toBeVisible();
  await expect(row(page, "Ben pays you")).toHaveCount(0);
  await expect(row(page, "Chitra pays you")).toBeVisible();
  await noSideScroll(page);
  for (const theme of ["light", "dark"] as const) {
    await showTheme(page, theme);
    await expectTheme(page, theme);
    await expect(page.getByText("Ben says they paid you")).toBeVisible();
    expect(await violationsOn(page), `waiting, ${theme}`).toEqual([]);
  }

  // Not yet: it stops asking, and can still arrive.
  await page.getByRole("button", { name: /^Not yet: Ben/ }).click();
  await expect(page.getByText("Ben will see it has not arrived")).toBeVisible();
  await expect(page.getByText("Ben says they paid you")).toHaveCount(0);
  await expect(row(page, "Ben pays you")).toBeVisible();
  expect(await states()).toEqual(["refused"]);
  await row(page, "Not arrived yet").last().click();
  const payment = page.getByRole("dialog", { name: "Payment" });
  await expect(payment.getByRole("button", { name: "Delete" })).toHaveCount(0);
  await payment.getByRole("button", { name: "Got it" }).click();

  // Got it, into an account.
  const gotIt = page.getByRole("dialog", { name: "Got it" });
  await expect(gotIt).toContainText("₹300 from Ben");
  await gotIt.getByLabel("In my records, paid into").click();
  await page.getByRole("option").nth(1).click();
  await expect(gotIt.getByText(/not as income/)).toBeVisible();
  expect(await violationsOn(page), "the got it sheet").toEqual([]);
  await gotIt.getByRole("button", { name: "Got it" }).click();
  await expect(page.getByText("Payment confirmed")).toBeVisible();
  await expect(row(page, "Ben pays you")).toHaveCount(0);
  expect(await states()).toEqual(["confirmed"]);
  const { data: got } = await demo
    .from("debt_movements")
    .select("kind, amount")
    .like("note", `%${GROUP} in%`);
  expect(got).toEqual([{ kind: "got_back", amount: 30000 }]);
});

test("money you say you paid waits, and can be asked about", async ({
  page,
}) => {
  const { groupId, states } = await makeGroup("out", "Ben");
  await signIn(page, `/groups/${groupId}`);
  await expect(page.getByText("you owe", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Paid: You to Ben" }).click();
  const settle = page.getByRole("dialog", { name: "Settle up" });
  await expect(
    settle.getByText("It counts once Ben says it arrived."),
  ).toBeVisible();
  await settle.getByRole("button", { name: "Save payment" }).click();
  await expect(page.getByText("Saved, waiting for Ben")).toBeVisible();

  const waiting = row(page, "Waiting for Ben").first();
  await expect(waiting).toContainText("₹300");
  await expect(
    page.getByRole("button", { name: "Paid: You to Ben" }),
  ).toHaveCount(0);
  // Still owed, until Ben says so.
  await expect(page.getByText("you owe", { exact: true })).toBeVisible();
  await noSideScroll(page);

  // The reminder is read before it goes, and goes to WhatsApp as written.
  await page.getByRole("button", { name: "Remind Ben" }).click();
  const remind = page.getByRole("dialog", { name: "Remind Ben" });
  await expect(remind.getByLabel("Message")).toHaveValue(
    /^Hi Ben, I paid you ₹300 for .+ Could you open the group in Paisa and tap Got it\?$/,
  );
  expect(await violationsOn(page), "the reminder").toEqual([]);
  await remind.getByLabel("Message").fill("Did it come & is it ₹300?");
  await page.evaluate(() => {
    window.open = (url) => {
      document.title = String(url);
      return null;
    };
  });
  await remind.getByRole("button", { name: "WhatsApp" }).click();
  await expect(page).toHaveTitle(
    `https://wa.me/?text=${encodeURIComponent("Did it come & is it ₹300?")}`,
  );

  // Ben says not yet. Asked again, he says it came.
  const { data } = await ben
    .from("split_settlements")
    .select("id")
    .eq("group_id", groupId)
    .single();
  const answer = async (got: boolean) => {
    const { error } = await ben.rpc("answer_split_settlement", {
      p_settlement: data!.id,
      p_got: got,
    });
    if (error) throw new Error(error.message);
  };
  await answer(false);
  await page.reload();
  await expect(page.getByText("Ben has not got it yet")).toBeVisible();
  await page.getByRole("button", { name: "Ask again: Ben" }).click();
  await expect(page.getByText("Asked Ben again")).toBeVisible();
  await expect(waiting).toBeVisible();
  expect(await states()).toEqual(["waiting"]);
  await answer(true);
  await page.reload();
  await expect(page.getByText("owed either way")).toBeVisible();
  await expect(page.getByText("Waiting to be confirmed")).toHaveCount(0);
});

test("recording what they already said is the answer to it", async ({
  page,
}) => {
  const { groupId, pay, states } = await makeGroup("both", "Asha");
  await pay("Ben", "Asha", 30000);
  await signIn(page, `/groups/${groupId}`);
  await page.getByRole("button", { name: "Other" }).click();
  const settle = page.getByRole("dialog", { name: "Settle up" });
  await settle.getByLabel("Paid by").click();
  await page.getByRole("option", { name: "Ben" }).click();
  await settle.getByLabel("Paid to").click();
  await page.getByRole("option", { name: "You" }).click();
  await settle.getByLabel("Amount").fill("300");
  await expect(
    settle.getByText("Ben already said they paid this. Saving confirms it."),
  ).toBeVisible();
  await expect(settle.getByText(/paid ahead/)).toHaveCount(0);
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await settle.getByRole("button", { name: "Save payment" }).click();
  await expect(page.getByText("Payment confirmed")).toBeVisible();
  expect(await states()).toEqual(["confirmed"]);
});

test("your own payment to somebody who left is yours to settle", async ({
  page,
}) => {
  const { demo, groupId, pay } = await makeGroup("left", "Ben");
  const id = await pay("Asha", "Ben", 30000, demo);
  const left = await ben.rpc("leave_split_group", { p_group: groupId });
  if (left.error) throw new Error(left.error.message);
  const no = await demo.rpc("answer_split_settlement", {
    p_settlement: id,
    p_got: false,
  });
  if (no.error) throw new Error(no.error.message);

  await signIn(page, `/groups/${groupId}`);
  await page.getByText("Ben has not got it yet").click();
  const payment = page.getByRole("dialog", { name: "Payment" });
  await expect(payment.getByRole("button", { name: "Got it" })).toBeVisible();
  await payment.getByRole("button", { name: "Delete" }).click();
  await page
    .getByRole("button", { name: "Delete", exact: true })
    .last()
    .click();
  await expect(page.getByText("Payment deleted")).toBeVisible();
});

test("paying too much is spending and money lent, and it can be undone", async ({
  page,
}) => {
  const { demo, groupId } = await makeGroup("over", "Ben");
  await signIn(page, `/groups/${groupId}`);
  await page.getByRole("button", { name: "Paid: You to Ben" }).click();
  const settle = page.getByRole("dialog", { name: "Settle up" });
  await settle.getByLabel("Amount").fill("500");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await settle.getByLabel("In my records, paid from").click();
  await page.getByRole("option").nth(1).click();
  await expect(
    settle.getByText("₹300 goes in as spending and ₹200 as money lent."),
  ).toBeVisible();
  await settle.locator("#settle-category").click();
  await page
    .getByRole("dialog", { name: "Choose a category" })
    .getByText("Food", { exact: true })
    .click();
  await settle.getByRole("button", { name: "Save payment" }).click();
  await expect(page.getByText("Saved, waiting for Ben")).toBeVisible();

  const mine = async () => {
    const [spent, lent] = await Promise.all([
      demo
        .from("transactions")
        .select("amount")
        .like("note", `%${GROUP} over%`),
      demo
        .from("debt_movements")
        .select("kind, amount")
        .like("note", `%${GROUP} over%`),
    ]);
    if (spent.error ?? lent.error)
      throw new Error("could not read the records");
    return [spent.data, lent.data];
  };
  expect(await mine()).toEqual([
    [{ amount: 30000 }],
    [{ kind: "lent", amount: 20000 }],
  ]);

  // Without the toast, which slides over the row as the sheet closes.
  await page.reload();
  await row(page, "Waiting for Ben").first().getByText("Waiting for").click();
  await page
    .getByRole("dialog", { name: "Payment" })
    .getByRole("button", { name: "Delete" })
    .click();
  await expect(page.getByText(/It is not in the balances yet/)).toBeVisible();
  await page
    .getByRole("button", { name: "Delete", exact: true })
    .last()
    .click();
  await expect(page.getByText("Payment deleted")).toBeVisible();
  expect(await mine()).toEqual([[], []]);
});

test("somebody who owes you can be reminded", async ({ page }) => {
  const { groupId } = await makeGroup("owed", "Asha");
  await signIn(page, `/groups/${groupId}`);
  await page.getByRole("button", { name: "Remind Chitra" }).click();
  await expect(
    page.getByRole("dialog", { name: "Remind Chitra" }).getByLabel("Message"),
  ).toHaveValue(/^Hi Chitra, you owe me ₹300 for /);
});

test("once whoever got it has left, the group's keeper is asked", async ({
  page,
}) => {
  // Ben keeps the group, so Asha is a member like any other.
  const chitra = await makePerson(uniqueEmail(), "password123", "Chitra");
  const asha = await demoClient();
  const { groupId, pay } = await makeGroup("kept", "Ben", {
    keeper: ["Ben", ben],
    joining: [
      ["Asha", asha],
      ["Chitra", chitra],
    ],
  });
  await pay("Asha", "Chitra", 30000, asha);
  const left = await chitra.rpc("leave_split_group", { p_group: groupId });
  if (left.error) throw new Error(left.error.message);

  await signIn(page, `/groups/${groupId}`);
  await expect(row(page, "Waiting for Ben").first()).toContainText("to Chitra");
  await page.getByRole("button", { name: "Remind Ben" }).click();
  await expect(
    page.getByRole("dialog", { name: "Remind Ben" }).getByLabel("Message"),
  ).toHaveValue(/^Hi Ben, I paid Chitra ₹300 for /);
});

test("a UPI ID can be added, copied and scanned", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const { demo, groupId } = await makeGroup("upi", "Ben");
  await signIn(page, `/groups/${groupId}`);

  // Ben has not added his, and nobody else may.
  await page.getByRole("button", { name: "Paid: You to Ben" }).click();
  const settle = page.getByRole("dialog", { name: "Settle up" });
  await expect(settle.getByLabel("Amount")).toBeVisible();
  await expect(settle.getByRole("button", { name: /UPI ID/ })).toHaveCount(0);

  // Chitra is a name only, so it can be added here.
  await settle.getByLabel("Paid to").click();
  await page.getByRole("option", { name: "Chitra" }).click();
  await settle.getByRole("button", { name: "Add Chitra's UPI ID" }).click();
  await settle.getByLabel("Chitra's UPI ID").fill("chitra");
  await settle.getByRole("button", { name: "Save UPI ID" }).click();
  await expect(
    settle.getByText("A UPI ID looks like name@bank."),
  ).toBeVisible();
  await settle.getByLabel("Chitra's UPI ID").fill("chitra@ybl");
  await settle.getByRole("button", { name: "Save UPI ID" }).click();
  await expect(settle.getByText("chitra@ybl")).toBeVisible();
  await settle.getByRole("button", { name: "Copy" }).click();
  await expect(page.getByText("UPI ID copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    "chitra@ybl",
  );
  await settle.getByRole("button", { name: "QR code" }).click();
  const code = settle.getByRole("img", { name: "QR code to pay Chitra" });
  await expect(code).toBeInViewport({ ratio: 0.95 });
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate(
      (dark) => document.documentElement.classList.toggle("dark", dark),
      theme === "dark",
    );
    expect(await violationsOn(page), `the QR code, ${theme}`).toEqual([]);
  }
  await noSideScroll(page);
  if (process.env.SHOTS) {
    await expect(page.getByText("UPI ID copied")).toHaveCount(0);
    await page.screenshot({ path: `${process.env.SHOTS}/qr.png` });
  }
  await settle.getByRole("button", { name: "Cancel" }).click();

  // Your own, under People; a reminder then carries it.
  await page.getByRole("button", { name: "More about this group" }).click();
  await page.getByRole("button", { name: /^People/ }).click();
  const people = page.getByRole("dialog", { name: "People" });
  await expect(people.getByRole("button", { name: "Edit Ben" })).toHaveCount(0);
  await people.getByRole("button", { name: "Edit Asha" }).click();
  await people.getByLabel("UPI ID").fill("asha@okaxis");
  if (process.env.SHOTS)
    await page.screenshot({ path: `${process.env.SHOTS}/people.png` });
  await people.getByRole("button", { name: "Save" }).click();
  await expect(people.getByText("asha@okaxis")).toBeVisible();
  const { data, error } = await demo
    .from("split_members")
    .select("name, upi_id")
    .eq("group_id", groupId)
    .order("name");
  if (error) throw new Error(error.message);
  expect(data).toEqual([
    { name: "Asha", upi_id: "asha@okaxis" },
    { name: "Ben", upi_id: null },
    { name: "Chitra", upi_id: "chitra@ybl" },
  ]);
});
