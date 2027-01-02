"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import {
  type ActionResult,
  fail,
  failFromDb,
  ok,
  parseInput,
} from "@/lib/action-result";
import { requireUser } from "@/lib/auth-guard";
import { dateFormat } from "@/lib/date-format";
import { localToInstant } from "@/lib/dates";
import { DEFAULT_TIME_ZONE } from "@/lib/month-param";
import { toDb, tryToMinor } from "@/lib/money";
import { getProfile } from "@/lib/profile";
import { localToday } from "@/lib/recurring-check";
import {
  type AddBillInput,
  type AnswerPaymentInput,
  type CreateGroupInput,
  type EditBillInput,
  type JoinGroupInput,
  type SettleInput,
  addBillSchema,
  addMemberSchema,
  answerPaymentSchema,
  billIdSchema,
  createGroupSchema,
  editBillSchema,
  groupIdSchema,
  joinGroupSchema,
  memberIdSchema,
  renameGroupSchema,
  renameMemberSchema,
  settleSchema,
  settlementIdSchema,
  upiIdSchema,
} from "@/lib/schemas/groups";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

/*
 * Shared groups. Every write is one database function (see the
 * shared_groups migration), which checks membership and keeps a bill's
 * shares adding up; these validate the input and say what went wrong.
 */

/**
 * The database's own refusals are sentences written for people (see the
 * migration); those are passed on. Anything else is logged and replaced.
 */
const READABLE = [
  "somebody has already taken that name",
  "this invite link no longer works",
  "a group has at most 50 people",
  "has bills in this group",
  "only the person who made the group can rename it",
  "only the person who made the group can delete it",
  "only the person who made the group can renew its link",
  "nobody else here uses paisa, so delete the group instead",
  "only the person who looks after the group can remove them",
  "leave the group instead",
  "only they can change their own name",
  "only they can change their own upi id",
  "only the people in it or whoever looks after the group can change it",
  "it is in the records of the person who added it, so only they can change it",
  "it is in somebody else's records, so they take it out first",
  "only the person it was paid to can confirm it",
  "only the person who paid can ask again",
  "this payment is already confirmed",
  "that payment is gone",
  "this group is in another currency",
  "the shares add up to",
  "not a member of this group",
];

function groupError(
  error: { message: string; code?: string; details?: string | null },
  fallback: string,
): ActionResult<never> {
  // Looks like one already there: the sheet offers to save it anyway.
  if (error.code === "PDUPE") {
    const day = error.details ? ` on ${dayInWords(error.details)}` : "";
    return fail(
      `This ${error.message}${day}. Save it only if it is another one.`,
      "duplicate",
    );
  }
  if (error.code === "PSTAL") {
    return fail("Somebody changed this bill first", "stale");
  }
  if (error.code === "23505") {
    return fail("Somebody in the group already has that name.", "name");
  }
  const message = error.message.toLowerCase();
  if (message.startsWith("has bills in this group")) {
    return fail("They have bills in this group, so their name stays.");
  }
  if (message.startsWith("the shares add up to")) {
    return fail("The amounts do not add up to the bill.", "shares");
  }
  if (READABLE.some((known) => message.startsWith(known))) {
    const sentence = error.message.replace(/paisa/i, "Paisa");
    return fail(`${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`);
  }
  return failFromDb(error, fallback);
}

const DAY = dateFormat({ timeZone: "UTC", day: "numeric", month: "short" });

function dayInWords(iso: string): string {
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ? "that day" : DAY.format(date);
}

function revalidateGroups(groupId?: string) {
  revalidatePath("/groups");
  // Only ever a group id: some callers pass the one their screen is on.
  if (groupId && /^[0-9a-f-]{36}$/i.test(groupId)) {
    revalidatePath(`/groups/${groupId}`);
  }
}

/** Your own records changed too: every balance screen is stale. */
function revalidateMoney() {
  revalidatePath("/accounts");
  revalidatePath("/home");
  revalidatePath("/records");
  revalidatePath("/analysis");
  revalidatePath("/budgets");
}

/** Midday on a local day, as lent_borrowed does; today itself is now. */
function instantFor(day: string, timeZone: string): string | null {
  if (day === localToday(timeZone)) return new Date().toISOString();
  return localToInstant(`${day}T12:00`, timeZone)?.toISOString() ?? null;
}

// ---------------------------------------------------------------- groups

export async function createGroup(
  input: CreateGroupInput,
): Promise<ActionResult<{ groupId: string }>> {
  const parsed = parseInput(createGroupSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const guard = await requireUser(supabase);
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await supabase.rpc("create_split_group", {
    p_name: parsed.data.name,
    p_my_name: parsed.data.myName,
    p_names: parsed.data.names,
  });
  if (error) return groupError(error, "Could not make the group. Try again.");

  revalidateGroups();
  return ok({ groupId: data });
}

export async function renameGroup(input: {
  groupId: string;
  name: string;
}): Promise<ActionResult> {
  const parsed = parseInput(renameGroupSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.rpc("rename_split_group", {
    p_group: parsed.data.groupId,
    p_name: parsed.data.name,
  });
  if (error) return groupError(error, "Could not rename the group.");

  revalidateGroups(parsed.data.groupId);
  return ok();
}

export async function deleteGroup(input: {
  groupId: string;
}): Promise<ActionResult> {
  const parsed = parseInput(groupIdSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_split_group", {
    p_group: parsed.data.groupId,
  });
  if (error) return groupError(error, "Could not delete the group.");

  revalidateGroups();
  redirect("/groups");
}

export async function leaveGroup(input: {
  groupId: string;
}): Promise<ActionResult> {
  const parsed = parseInput(groupIdSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.rpc("leave_split_group", {
    p_group: parsed.data.groupId,
  });
  if (error) return groupError(error, "Could not leave the group.");

  revalidateGroups();
  redirect("/groups");
}

export async function renewInvite(input: {
  groupId: string;
}): Promise<ActionResult<{ token: string }>> {
  const parsed = parseInput(groupIdSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("renew_split_invite", {
    p_group: parsed.data.groupId,
  });
  if (error) return groupError(error, "Could not make a new link.");

  revalidateGroups(parsed.data.groupId);
  return ok({ token: data });
}

// --------------------------------------------------------------- members

export async function addMember(input: {
  groupId: string;
  name: string;
}): Promise<ActionResult> {
  const parsed = parseInput(addMemberSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.rpc("add_split_member", {
    p_group: parsed.data.groupId,
    p_name: parsed.data.name,
  });
  if (error) return groupError(error, "Could not add them.");

  revalidateGroups(parsed.data.groupId);
  return ok();
}

export async function renameMember(input: {
  memberId: string;
  name: string;
  groupId: string;
}): Promise<ActionResult> {
  const parsed = parseInput(renameMemberSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.rpc("rename_split_member", {
    p_member: parsed.data.memberId,
    p_name: parsed.data.name,
  });
  if (error) return groupError(error, "Could not rename them.");

  revalidateGroups(input.groupId);
  return ok();
}

/** Theirs to copy or scan when somebody pays them. Blank takes it away. */
export async function setUpiId(input: {
  memberId: string;
  upiId: string;
  groupId: string;
}): Promise<ActionResult> {
  const parsed = parseInput(upiIdSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.rpc("set_split_upi", {
    p_member: parsed.data.memberId,
    p_upi: parsed.data.upiId,
  });
  if (error) return groupError(error, "Could not save the UPI ID.");

  revalidateGroups(input.groupId);
  return ok();
}

export async function removeMember(input: {
  memberId: string;
  groupId: string;
}): Promise<ActionResult> {
  const parsed = parseInput(memberIdSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_split_member", {
    p_member: parsed.data.memberId,
  });
  if (error) return groupError(error, "Could not remove them.");

  revalidateGroups(input.groupId);
  return ok();
}

export async function joinGroup(
  input: JoinGroupInput,
): Promise<ActionResult<{ groupId: string }>> {
  const parsed = parseInput(joinGroupSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const guard = await requireUser(supabase);
  if (!guard.ok) return fail(guard.error);

  const { data, error } = await supabase.rpc("join_split_group", {
    p_token: parsed.data.token,
    ...(parsed.data.memberId
      ? { p_member: parsed.data.memberId }
      : { p_name: parsed.data.name }),
  });
  if (error) return groupError(error, "Could not join the group. Try again.");

  revalidateGroups(data);
  return ok({ groupId: data });
}

// ------------------------------------------------------------ bills, settling

/** The bill's own arguments, shared by adding and editing. */
type BillArgs = Omit<
  Database["public"]["Functions"]["add_split_bill"]["Args"],
  "p_group"
>;

type BillValue = AddBillInput & {
  amount: string;
  shares: { memberId: string; amount?: string }[];
};

/**
 * What add_split_bill and edit_split_bill both take, from a validated bill:
 * amounts in the group's minor units, and the posting with its local time.
 */
async function billArgs(
  supabase: Awaited<ReturnType<typeof createClient>>,
  value: BillValue,
): Promise<ActionResult<BillArgs>> {
  const { data: group, error: groupLoad } = await supabase
    .from("split_groups")
    .select("decimal_places")
    .eq("id", value.groupId)
    .maybeSingle();
  if (groupLoad) return failFromDb(groupLoad, "Could not save the bill.");
  if (!group) return fail("That group is gone.");

  const decimals = group.decimal_places;
  const amount = tryToMinor(value.amount, decimals);
  if (amount === null || amount <= 0n) {
    return fail("An amount has to be more than zero.", "amount");
  }

  const shares: {
    member_id: string;
    amount?: number;
    parts?: number;
    filled?: boolean;
  }[] = [];
  for (const share of value.shares) {
    if (value.split === "equal") {
      shares.push({ member_id: share.memberId });
      continue;
    }
    const minor = tryToMinor(share.amount || "0", decimals);
    if (minor === null || minor < 0n) {
      return fail("Each share is an amount of zero or more.", "shares");
    }
    shares.push({
      member_id: share.memberId,
      amount: toDb(minor),
      ...(share.parts ? { parts: share.parts } : {}),
      ...(share.filled ? { filled: true } : {}),
    });
  }

  const profile = await getProfile();
  const timeZone = profile?.timezone ?? DEFAULT_TIME_ZONE;
  const at = value.accountId ? instantFor(value.spentOn, timeZone) : null;

  return ok({
    p_note: value.note,
    p_amount: toDb(amount),
    p_spent_on: value.spentOn,
    p_paid_by: value.paidBy,
    p_split: value.split,
    p_shares: shares,
    ...(value.accountId
      ? {
          p_account_id: value.accountId,
          p_category_id: value.categoryId,
          ...(at ? { p_occurred_at: at } : {}),
        }
      : {}),
  });
}

export async function addBill(
  input: AddBillInput,
): Promise<ActionResult<{ billId: string }>> {
  const parsed = parseInput(addBillSchema, input);
  if (!parsed.ok) return parsed;
  const value = parsed.data;

  const supabase = await createClient();
  const built = await billArgs(supabase, value);
  if (!built.ok) return built;

  const { data, error } = await supabase.rpc("add_split_bill", {
    p_group: value.groupId,
    ...built.data,
    p_check: !value.anyway,
    ...(value.saveId ? { p_client_id: value.saveId } : {}),
  });
  if (error) return groupError(error, "Could not save the bill. Try again.");

  revalidateGroups(value.groupId);
  if (value.accountId) revalidateMoney();
  return ok({ billId: data });
}

/**
 * Changes a bill you may change. If you added it, what it put in your
 * records before is taken back and posted again as it now is.
 */
export async function editBill(input: EditBillInput): Promise<ActionResult> {
  const parsed = parseInput(editBillSchema, input);
  if (!parsed.ok) return parsed;
  const value = parsed.data;

  const supabase = await createClient();
  const built = await billArgs(supabase, value);
  if (!built.ok) return built;

  const { error } = await supabase.rpc("edit_split_bill", {
    p_bill: value.billId,
    ...built.data,
    p_version: value.version,
  });
  if (error) return groupError(error, "Could not save the bill. Try again.");

  revalidateGroups(value.groupId);
  // Even without an account now: the old version may have posted.
  revalidateMoney();
  return ok();
}

export async function deleteBill(input: {
  billId: string;
  groupId: string;
}): Promise<ActionResult> {
  const parsed = parseInput(billIdSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_split_bill", {
    p_bill: parsed.data.billId,
  });
  if (error) return groupError(error, "Could not delete the bill.");

  revalidateGroups(input.groupId);
  revalidateMoney();
  return ok();
}

export async function settleUp(
  input: SettleInput,
): Promise<ActionResult<{ settlementId: string }>> {
  const parsed = parseInput(settleSchema, input);
  if (!parsed.ok) return parsed;
  const value = parsed.data;

  const supabase = await createClient();
  const { data: group, error: groupLoad } = await supabase
    .from("split_groups")
    .select("decimal_places")
    .eq("id", value.groupId)
    .maybeSingle();
  if (groupLoad) return failFromDb(groupLoad, "Could not save that.");
  if (!group) return fail("That group is gone.");

  const amount = tryToMinor(value.amount, group.decimal_places);
  if (amount === null || amount <= 0n) {
    return fail("An amount has to be more than zero.", "amount");
  }

  const profile = await getProfile();
  const timeZone = profile?.timezone ?? DEFAULT_TIME_ZONE;
  const at = value.accountId ? instantFor(value.settledOn, timeZone) : null;

  const { data, error } = await supabase.rpc("settle_split", {
    p_group: value.groupId,
    p_from: value.fromMember,
    p_to: value.toMember,
    p_amount: toDb(amount),
    p_settled_on: value.settledOn,
    p_check: !value.anyway,
    ...(value.saveId ? { p_client_id: value.saveId } : {}),
    ...(value.accountId
      ? {
          p_account_id: value.accountId,
          ...(value.categoryId ? { p_category_id: value.categoryId } : {}),
          ...(at ? { p_occurred_at: at } : {}),
        }
      : {}),
  });
  if (error) {
    if (/pick a category/i.test(error.message)) {
      return fail("Pick a category for what you paid.", "categoryId");
    }
    return groupError(error, "Could not save that. Try again.");
  }

  revalidateGroups(value.groupId);
  revalidateMoney();
  return ok({ settlementId: data });
}

/** "Got it" or "Not yet", to somebody who says they paid. */
export async function answerPayment(
  input: AnswerPaymentInput,
): Promise<ActionResult> {
  const parsed = parseInput(answerPaymentSchema, input);
  if (!parsed.ok) return parsed;
  const { settlementId, groupId, got, accountId } = parsed.data;

  const supabase = await createClient();
  let at: string | null = null;
  if (accountId) {
    const { data, error } = await supabase
      .from("split_settlements")
      .select("settled_on")
      .eq("id", settlementId)
      .maybeSingle();
    if (error) return failFromDb(error, "Could not save that.");
    if (!data) return fail("That payment is gone.");
    const profile = await getProfile();
    at = instantFor(data.settled_on, profile?.timezone ?? DEFAULT_TIME_ZONE);
  }

  const { error } = await supabase.rpc("answer_split_settlement", {
    p_settlement: settlementId,
    p_got: got,
    ...(accountId ? { p_account_id: accountId } : {}),
    ...(at ? { p_occurred_at: at } : {}),
  });
  if (error) return groupError(error, "Could not save that. Try again.");

  revalidateGroups(groupId);
  revalidateMoney();
  return ok();
}

/** Asks again, after "Not yet". */
export async function askPaymentAgain(input: {
  settlementId: string;
  groupId: string;
}): Promise<ActionResult> {
  const parsed = parseInput(settlementIdSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.rpc("resend_split_settlement", {
    p_settlement: parsed.data.settlementId,
  });
  if (error) return groupError(error, "Could not ask again.");

  revalidateGroups(input.groupId);
  revalidateMoney();
  return ok();
}

/** Out of your own records; the payment stays in the group. */
export async function takePaymentOut(input: {
  settlementId: string;
  groupId: string;
}): Promise<ActionResult> {
  const parsed = parseInput(settlementIdSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.rpc("unpost_split_settlement", {
    p_settlement: parsed.data.settlementId,
  });
  if (error) return groupError(error, "Could not take it out.");

  revalidateGroups(input.groupId);
  revalidateMoney();
  return ok();
}

export async function deleteSettlement(input: {
  settlementId: string;
  groupId: string;
}): Promise<ActionResult> {
  const parsed = parseInput(settlementIdSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const { error } = await supabase.rpc("delete_split_settlement", {
    p_settlement: parsed.data.settlementId,
  });
  if (error) return groupError(error, "Could not delete that.");

  revalidateGroups(input.groupId);
  revalidateMoney();
  return ok();
}
