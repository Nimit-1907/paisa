import { type Page, expect, test } from "@playwright/test";

import { anonClient, deleteDemoRows, demoClient } from "./cleanup";
import { emailedCode, uniqueEmail } from "./mailpit";
import { signIn } from "./sign-in";
import { expectTheme, showTheme } from "./theme";
import { violationsOn } from "./violations";

/*
 * A group from both sides. The demo user makes one with two names, pays a
 * ₹900 dinner from an account, and is owed ₹600. A second person signs up,
 * opens the invite link, takes the name Ben, sees that he owes ₹300 and
 * records paying it. The demo user is then owed ₹300.
 *
 * The group, and what the bill put in the demo user's own records, are
 * removed afterwards whatever happened.
 */
const GROUP = `E2E Group ${Date.now().toString(36).slice(-5)}`;
const BEN_EMAIL = uniqueEmail();
const BEN_PASSWORD = "password123";

test.beforeAll(makeBen);

test.afterAll(async () => {
  const supabase = await demoClient();
  const { data: groups } = await supabase
    .from("split_groups")
    .select("id")
    .like("name", "E2E Group%");
  for (const group of groups ?? []) {
    const { error } = await supabase.rpc("delete_split_group", {
      p_group: group.id,
    });
    if (error) throw new Error(`group cleanup: ${error.message}`);
  }
  await deleteDemoRows([
    { table: "transactions", column: "note", pattern: "%E2E Group%" },
    { table: "debt_movements", column: "note", pattern: "%E2E Group%" },
  ]);
});

/** Ben: signed up, confirmed and named, ready to sign in. */
async function makeBen() {
  const ben = anonClient();
  const { error } = await ben.auth.signUp({
    email: BEN_EMAIL,
    password: BEN_PASSWORD,
  });
  if (error) throw new Error(`Ben's signup: ${error.message}`);
  const confirmed = await ben.auth.verifyOtp({
    email: BEN_EMAIL,
    token: await emailedCode(BEN_EMAIL),
    type: "email",
  });
  if (confirmed.error)
    throw new Error(`Ben's code: ${confirmed.error.message}`);

  const signedIn = await ben.auth.signInWithPassword({
    email: BEN_EMAIL,
    password: BEN_PASSWORD,
  });
  if (signedIn.error)
    throw new Error(`Ben's sign-in: ${signedIn.error.message}`);
  // Past onboarding, which only asks for a name.
  const named = await ben
    .from("profiles")
    .update({ display_name: "Ben" })
    .eq("id", signedIn.data.user.id);
  if (named.error) throw new Error(`Ben's name: ${named.error.message}`);
}

async function signInAs(
  page: Page,
  email: string,
  password: string,
  next: string,
) {
  await page.goto(`/login?next=${encodeURIComponent(next)}`);
  await page.waitForFunction(() => {
    const node = document.querySelector("button");
    return node
      ? Object.keys(node).some((key) => key.startsWith("__reactFiber$"))
      : false;
  });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: /sign in/i }).click();
}

test("a group splits a bill, takes a member by link, and settles up", async ({
  page,
  browser,
}) => {
  await signIn(page, "/groups");

  // A group with two names.
  await page.getByRole("button", { name: "New group" }).first().click();
  await page.getByLabel("Name", { exact: true }).fill(GROUP);
  const people = page.getByRole("textbox", { name: "People" });
  await people.fill("Ben");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  // Typed and not added still counts.
  await people.fill("Chitra");
  await page.getByRole("button", { name: "Add group" }).click();
  await expect(page.getByRole("heading", { name: GROUP })).toBeVisible();

  // Its people are a stack that spreads, with a name under each.
  const faces = page.getByRole("button", {
    name: "3 people: You, Ben, Chitra",
  });
  const last = faces.locator(".face").last();
  const stacked = (await last.boundingBox())!.x;
  await faces.click();
  await expect(faces).toHaveAttribute("aria-expanded", "true");
  await expect
    .poll(async () => (await last.boundingBox())!.x - stacked)
    .toBeGreaterThan(40);

  // ₹900, equally, paid from an account: ₹600 owed back.
  await page.getByRole("button", { name: "Add bill" }).first().click();
  const sheet = page.getByRole("dialog", { name: "Add a bill" });
  await expect(sheet.getByLabel("Amount")).toBeFocused();
  await page.keyboard.type("900");
  await sheet.getByLabel("What for").fill("Dinner");
  await expect(sheet.getByText("₹600 owed to you")).toBeVisible();
  // Whether or not an earlier "Dinner" has already picked its category.
  await sheet.getByRole("button", { name: /Your share, from/ }).click();
  const records = page.getByRole("dialog", { name: "In your records" });
  await expect(
    records.getByText("Your ₹300 is spending, the other ₹600 is money lent"),
  ).toBeVisible();
  await records.getByText("Food", { exact: true }).click();
  await records.getByRole("button", { name: "Done", exact: true }).click();
  await sheet.getByRole("button", { name: "Add bill" }).click();
  await expect(page.getByText("Dinner added")).toBeVisible();
  await expect(page.getByText("owed to you", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Ben pays you" }),
  ).toBeVisible();

  // Ben opens the link and takes his name.
  const supabase = await demoClient();
  const { data: group } = await supabase
    .from("split_groups")
    .select("id, invite_token")
    .eq("name", GROUP)
    .single();
  const benContext = await browser.newContext();
  const benPage = await benContext.newPage();
  await signInAs(
    benPage,
    BEN_EMAIL,
    BEN_PASSWORD,
    `/groups/join/${group!.invite_token}`,
  );
  await expect(benPage.getByText("Are you one of these?")).toBeVisible({
    timeout: 60_000,
  });
  await benPage.getByRole("button", { name: "Ben", exact: true }).click();
  await benPage.getByRole("button", { name: "Join as Ben" }).click();
  await expect(benPage.getByText("you owe", { exact: true })).toBeVisible();

  // He pays his ₹300, from the suggestion.
  await benPage.getByRole("button", { name: /^Paid: You to/ }).click();
  await benPage
    .getByRole("dialog", { name: "Settle up" })
    .getByRole("button", { name: "Save payment" })
    .click();
  await expect(benPage.getByText("Payment recorded")).toBeVisible();
  await expect(benPage.getByText("owed either way")).toBeVisible();
  await benContext.close();

  // The demo user is now owed only Chitra's ₹300.
  await page.reload();
  await expect(page.getByText("owed to you", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Chitra pays you" }),
  ).toBeVisible();
  await expect(
    page.getByRole("listitem").filter({ hasText: "Ben pays you" }),
  ).toHaveCount(0);
  await expect(page.getByText("Ben paid you")).toBeVisible();

  // The dinner was ₹1,200: changed from its sheet, the sums follow. Asha is
  // owed ₹800 of it, less Ben's ₹300: ₹500.
  await page
    .getByRole("listitem")
    .filter({ hasText: "Dinner" })
    .first()
    .click();
  await page
    .getByRole("dialog", { name: "Dinner" })
    .getByRole("button", { name: "Edit" })
    .click();
  const edit = page.getByRole("dialog", { name: "Change the bill" });
  await expect(edit.getByLabel("What for")).toHaveValue("Dinner");
  await edit.getByLabel("Amount").fill("1200");
  await expect(edit.getByText("₹800 owed to you")).toBeVisible();
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Dinner changed")).toBeVisible();
  await expect(page.getByText(/₹500/).first()).toBeVisible();

  // The screen, in both themes, and the bill sheet open.
  for (const theme of ["light", "dark"] as const) {
    await showTheme(page, theme);
    await expectTheme(page, theme);
    await expect(page.getByRole("heading", { name: GROUP })).toBeVisible();
    expect(await violationsOn(page), `group screen in ${theme} mode`).toEqual(
      [],
    );
  }
  await page.getByRole("button", { name: "Add bill" }).first().click();
  await expect(page.getByRole("dialog", { name: "Add a bill" })).toBeVisible();
  expect(await violationsOn(page), "the bill sheet").toEqual([]);
});

/*
 * The mistakes two people make with one group, each from the screen: the
 * same bill twice, one payment recorded by both, an edit of a bill that has
 * changed since, and somebody who has to go.
 */
test("a group's figures survive two people using it", async ({ page }) => {
  const name = `${GROUP} safe`;
  const today = new Date().toLocaleDateString("en-CA", {
    timeZone: "Asia/Kolkata",
  });
  const demo = await demoClient();
  const { data: groupId, error } = await demo.rpc("create_split_group", {
    p_name: name,
    p_my_name: "Asha",
    p_names: ["Ben"],
  });
  if (error) throw new Error(error.message);
  const { data: group } = await demo
    .from("split_groups")
    .select("invite_token, members:split_members(id, name)")
    .eq("id", groupId)
    .single();
  const idOf = (who: string) =>
    group!.members.find((member) => member.name === who)!.id;

  const ben = anonClient();
  await ben.auth.signInWithPassword({
    email: BEN_EMAIL,
    password: BEN_PASSWORD,
  });
  const joined = await ben.rpc("join_split_group", {
    p_token: group!.invite_token,
    p_member: idOf("Ben"),
  });
  if (joined.error) throw new Error(joined.error.message);

  // Ben has already added the dinner Asha paid.
  const dinner = {
    p_note: "Dinner",
    p_spent_on: today,
    p_paid_by: idOf("Asha"),
    p_split: "equal",
    p_shares: [{ member_id: idOf("Asha") }, { member_id: idOf("Ben") }],
  };
  const { data: billId } = await ben.rpc("add_split_bill", {
    p_group: groupId,
    p_amount: 90000,
    ...dinner,
  });

  await signIn(page, `/groups/${groupId}`);
  await expect(page.getByRole("heading", { name })).toBeVisible();

  // The same amount again is asked about, by the button, and not saved.
  await page.getByRole("button", { name: "Add bill" }).first().click();
  const sheet = page.getByRole("dialog", { name: "Add a bill" });
  await sheet.getByLabel("Amount").fill("900");
  await sheet.getByLabel("What for").fill("Food");
  await sheet.getByRole("button", { name: /^Choose a category Your/ }).click();
  const records = page.getByRole("dialog", { name: "In your records" });
  await records.getByLabel("Paid from").click();
  await page.getByRole("option", { name: "Leave out of my records" }).click();
  await records.getByRole("button", { name: "Done", exact: true }).click();
  await expect(sheet.getByText(/^Same as Dinner, .+\?$/)).toBeInViewport({
    ratio: 0.95,
  });
  const anyway = sheet.getByRole("button", { name: "Add anyway" });
  await expect(anyway).toBeVisible();
  expect(await violationsOn(page), "the duplicate question").toEqual([]);
  // Another amount is another bill: the question goes.
  await sheet.getByLabel("Amount").fill("901");
  await expect(anyway).toHaveCount(0);
  // One added since this screen was drawn: the database asks instead.
  const tea = await ben.rpc("add_split_bill", {
    p_group: groupId,
    p_amount: 90100,
    ...dinner,
    p_note: "Tea",
  });
  if (tea.error) throw new Error(tea.error.message);
  await sheet.getByRole("button", { name: "Add bill" }).click();
  await expect(
    sheet.getByText("Somebody just added the same amount"),
  ).toBeVisible();
  await expect(anyway).toBeVisible();
  const gone = await ben.rpc("delete_split_bill", { p_bill: tea.data! });
  if (gone.error) throw new Error(gone.error.message);
  await sheet.getByRole("button", { name: "Cancel" }).click();
  await expect(sheet).toBeHidden();

  // Asha opens the dinner Ben added, because she paid it. It changes under
  // her, and her edit does not write over his.
  const row = page.getByRole("listitem").filter({ hasText: "Dinner" }).first();
  await row.click();
  await page
    .getByRole("dialog", { name: "Dinner" })
    .getByRole("button", { name: "Edit" })
    .click();
  const edit = page.getByRole("dialog", { name: "Change the bill" });
  await expect(edit.getByLabel("What for")).toHaveValue("Dinner");
  const changed = await ben.rpc("edit_split_bill", {
    p_bill: billId!,
    p_amount: 100000,
    ...dinner,
  });
  if (changed.error) throw new Error(changed.error.message);
  await edit.getByLabel("What for").fill("Supper");
  await edit.getByRole("button", { name: "Save changes" }).click();
  await expect(
    page.getByText("Somebody changed this bill first"),
  ).toBeVisible();
  await expect(edit).toBeHidden();
  await expect(row).toContainText("1,000");

  // Ben says he paid his ₹500. Asha records it too, and is asked.
  await page.getByRole("button", { name: /^Paid: Ben to you/ }).click();
  const settle = page.getByRole("dialog", { name: "Settle up" });
  await expect(settle.getByLabel("Amount")).toHaveValue(/^500(\.00)?$/);
  await settle.getByLabel("Amount").fill("700");
  await expect(settle.getByText(/200(\.00)? more than is owed/)).toBeVisible();
  await settle.getByLabel("Amount").fill("500");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  const paid = await ben.rpc("settle_split", {
    p_group: groupId,
    p_from: idOf("Ben"),
    p_to: idOf("Asha"),
    p_amount: 50000,
    p_settled_on: today,
  });
  if (paid.error) throw new Error(paid.error.message);
  await settle.getByRole("button", { name: "Save payment" }).click();
  await expect(
    settle.getByText(/looks the same as a payment on/),
  ).toBeInViewport({ ratio: 0.95 });
  await settle.getByRole("button", { name: "Cancel" }).click();
  await page.reload();
  await expect(page.getByText("All square")).toBeVisible();

  // Leaving says who takes over; removing Ben makes him a name again.
  const more = page.getByRole("button", { name: "More about this group" });
  await more.click();
  await page.getByRole("button", { name: /^Leave/ }).click();
  await expect(
    page.getByText(/Somebody else will look after it/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  // Closing, it never turns into the question about deleting.
  await expect(page.getByText(`Delete ${name}?`)).toHaveCount(0);
  await more.click();
  await page.getByRole("button", { name: /^People/ }).click();
  const people = page.getByRole("dialog", { name: "People" });
  await people.getByRole("button", { name: "Remove Ben" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText("Ben removed")).toBeVisible();
  await expect(people.getByText("A name only")).toBeVisible();
  const seen = await ben.from("split_groups").select("id").eq("id", groupId);
  expect(seen.data).toEqual([]);
});

/*
 * Fifteen people. The chart is no taller than for three and says the same
 * as the figures; every sheet fits a small phone; the sums can be checked.
 */
test("a group of fifteen reads on a small phone", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  const names = [
    "Asha",
    "Anil",
    "Arjun",
    "Bhavna",
    "Dev",
    "Farah",
    "Ishan",
    "Kabir",
    "Karan",
    "Meera",
    "Neha",
    "Ravi",
    "Sana",
    "Zoya",
  ];
  const demo = await demoClient();
  const { data: groupId, error } = await demo.rpc("create_split_group", {
    p_name: `${GROUP} big`,
    p_my_name: "Demo",
    p_names: names,
  });
  if (error) throw new Error(error.message);
  const { data: members } = await demo
    .from("split_members")
    .select("id, name")
    .eq("group_id", groupId);
  const idOf = (who: string) =>
    members!.find((member) => member.name === who)!.id;
  const everyone = members!.map((member) => ({ member_id: member.id }));
  for (const [note, amount, payer, day, shares] of [
    ["Villa, 3 nights", 4500000, "Demo", "2026-12-26", everyone],
    ["Bus", 2250000, "Anil", "2026-11-26", everyone],
    ["Paragliding", 1200000, "Dev", "2026-12-27", everyone.slice(0, 6)],
    ["Dinner", 945000, "Kabir", "2026-12-28", everyone],
  ] as const) {
    const added = await demo.rpc("add_split_bill", {
      p_group: groupId,
      p_note: note,
      p_amount: amount,
      p_spent_on: day,
      p_paid_by: idOf(payer),
      p_split: "equal",
      p_shares: [...shares],
    });
    if (added.error) throw new Error(added.error.message);
  }

  await signIn(page, `/groups/${groupId}`);
  const chart = page.getByRole("slider", { name: "Balance of each person" });
  await expect(chart).toHaveAttribute("aria-valuetext", /^You get back ₹/);
  expect((await chart.boundingBox())!.height).toBeLessThan(150);
  await expect(page.getByRole("button", { name: /^Paid:/ })).toHaveCount(3);
  // Two bills on a 26th: the month over each says which.
  for (const month of ["December 2026", "November 2026"]) {
    await expect(page.getByRole("heading", { name: month })).toHaveCount(1);
  }

  // One slide to the other end: somebody who owes, and how it adds up.
  const box = (await chart.boundingBox())!;
  await page.touchscreen.tap(box.x + box.width - 8, box.y + 20);
  await expect(chart).toHaveAttribute("aria-valuetext", / owes ₹/);
  await chart.press("Home");
  await expect(chart).toHaveAttribute("aria-valuetext", /back ₹/);
  await chart.press("End");
  const line = page.getByRole("button", { name: / owes ₹/ });
  await line.click();
  await expect(page.getByText("How what they owe adds up")).toBeVisible();
  await expect(page.getByText("Their share of bills")).toBeVisible();
  expect(await violationsOn(page), "how it adds up").toEqual([]);
  await page.getByRole("button", { name: "Close" }).first().click();

  // A bill between many is one line until each person is asked for.
  await page.getByRole("button", { name: /^Dinner/ }).click();
  await expect(page.getByText("Between 15 people")).toBeVisible();
  await expect(page.getByLabel("Shares")).toBeHidden();
  await page.getByRole("button", { name: "Each person 15" }).click();
  await expect(page.getByLabel("Shares").getByRole("term")).toHaveCount(15);
  await expect(page.getByLabel("Shares").getByRole("term").nth(1)).toHaveText(
    "Anil",
  );
  expect(await violationsOn(page), "a bill between many").toEqual([]);
  await page.getByRole("button", { name: "Close" }).first().click();
  await expect(page.getByText("Between 15 people")).toBeHidden();

  // Every payment, and everyone.
  await page.getByRole("button", { name: /payments in all/ }).click();
  await expect(page.getByText("Between the others")).toBeVisible();
  expect(await violationsOn(page), "every payment").toEqual([]);
  // One of them opens the payment, filled in, in place of the list.
  await page.getByRole("button", { name: /^Arjun pays you/ }).click();
  await expect(page.getByLabel("Amount")).toHaveValue("7,130.00");
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await page.getByRole("button", { name: "Close" }).first().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("Between the others")).toBeHidden();
  await chart.press("Home");
  for (let step = 0; step < 15; step += 1) {
    if (/^You /.test((await chart.getAttribute("aria-valuetext"))!)) break;
    await chart.press("ArrowRight");
  }
  await page.getByRole("button", { name: /All 15 people/ }).click();
  const sheet = page.getByRole("dialog", { name: "Everyone" });
  await expect(sheet.getByRole("listitem")).toHaveCount(15);
  expect(await violationsOn(page), "everyone").toEqual([]);
  await sheet.getByRole("button", { name: /^Anil/ }).click();
  await expect(page.getByText("How what they get back adds up")).toBeVisible();
  await expect(sheet).toBeHidden();
  await page.getByRole("button", { name: "Close" }).first().click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  for (const theme of ["light", "dark"] as const) {
    await showTheme(page, theme);
    await expectTheme(page, theme);
    await expect(chart).toBeVisible();
    expect(await violationsOn(page), `fifteen in ${theme} mode`).toEqual([]);
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(wide).toBe(false);
  }
});
