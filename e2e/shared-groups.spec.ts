import AxeBuilder from "@axe-core/playwright";
import { type Page, expect, test } from "@playwright/test";

import { anonClient, deleteDemoRows, demoClient } from "./cleanup";
import { emailedCode, uniqueEmail } from "./mailpit";
import { signIn } from "./sign-in";
import { expectTheme, showTheme } from "./theme";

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
const TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

async function violationsOn(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(TAGS).analyze();
  return results.violations.map((violation) => ({
    id: violation.id,
    nodes: violation.nodes.map((node) => node.target.join(" ")),
  }));
}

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
  await sheet.getByLabel("Amount").click();
  await page.keyboard.type("900");
  await sheet.getByLabel("What for").fill("Dinner");
  await expect(
    sheet.getByText(/Your share, ₹300(\.00)?, goes in as spending/),
  ).toBeVisible();
  await sheet.getByRole("button", { name: /Category/ }).click();
  await page
    .getByRole("dialog", { name: "Choose a category" })
    .getByText("Food", { exact: true })
    .click();
  await sheet.getByRole("button", { name: "Add bill" }).click();
  await expect(page.getByText("Dinner added")).toBeVisible();
  await expect(page.getByText("owed to you in this group")).toBeVisible();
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
  await expect(benPage.getByText("you owe in this group")).toBeVisible();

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
  await expect(page.getByText("owed to you in this group")).toBeVisible();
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
  // The docked keypad is up over the footer: Done puts it away, as a thumb would.
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    edit.getByText(/Your share, ₹400(\.00)?, goes in as spending/),
  ).toBeVisible();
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
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await sheet.getByLabel("What for").fill("Food");
  await sheet.getByLabel("In my records, paid from").click();
  await page.getByRole("option", { name: "Leave out of my records" }).click();
  await sheet.getByRole("button", { name: "Add bill" }).click();
  await expect(sheet.getByText(/looks the same as Dinner on/)).toBeInViewport({
    ratio: 0.95,
  });
  const anyway = sheet.getByRole("button", { name: "Add anyway" });
  await expect(anyway).toBeVisible();
  expect(await violationsOn(page), "the duplicate question").toEqual([]);
  // Another amount is another bill: the question goes.
  await sheet.getByLabel("Amount").fill("901");
  await expect(anyway).toHaveCount(0);
  await page.getByRole("button", { name: "Done", exact: true }).click();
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
  await expect(page.getByText("owed either way")).toBeVisible();

  // Leaving says who takes over; removing Ben makes him a name again.
  await page.getByRole("button", { name: "Leave", exact: true }).click();
  await expect(
    page.getByText(/Somebody else will look after it/),
  ).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  // Closing, it never turns into the question about deleting.
  await expect(page.getByText(`Delete ${name}?`)).toHaveCount(0);
  await page.getByRole("button", { name: "Manage" }).click();
  const people = page.getByRole("dialog", { name: "People" });
  await people.getByRole("button", { name: "Remove Ben" }).click();
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByText("Ben removed")).toBeVisible();
  await expect(people.getByText("A name only")).toBeVisible();
  const seen = await ben.from("split_groups").select("id").eq("id", groupId);
  expect(seen.data).toEqual([]);
});
