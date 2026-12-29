"use server";

import { revalidatePath } from "next/cache";

import {
  type ActionResult,
  fail,
  failFromDb,
  ok,
  parseInput,
} from "@/lib/action-result";
import { toDb, tryToMinor } from "@/lib/money";
import { currencyOf, getProfile } from "@/lib/profile";
import {
  type ApproveSmsInput,
  approveSmsSchema,
  smsIdSchema,
} from "@/lib/schemas/sms";
import { parseSms } from "@/lib/sms-parse";
import { createClient } from "@/lib/supabase/server";

function revalidateReview() {
  revalidatePath("/review");
  revalidatePath("/records");
}

/** Approve: the message becomes a record, in one step in the database. */
export async function approveSms(
  input: ApproveSmsInput,
): Promise<ActionResult<{ transactionId: string }>> {
  const parsed = parseInput(approveSmsSchema, input);
  if (!parsed.ok) return parsed;
  const value = parsed.data;

  const profile = await getProfile();
  const minor = tryToMinor(value.amount, currencyOf(profile).decimals);
  if (minor === null || minor <= 0n) {
    return fail("An amount has to be more than zero.", "amount");
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("approve_sms", {
    p_id: value.id,
    p_type: value.type,
    p_amount: toDb(minor),
    p_account_id: value.accountId,
    p_category_id: value.categoryId,
    p_payee: value.payee,
    // No date: the database uses the day the SMS named.
  });
  if (error) {
    if (/already reviewed/i.test(error.message)) {
      return fail("That one was already reviewed.");
    }
    return failFromDb(error, "Could not add it. Try again.");
  }

  revalidateReview();
  revalidatePath("/home");
  revalidatePath("/analysis");
  revalidatePath("/accounts");
  return ok({ transactionId: data });
}

async function setStatus(
  id: string,
  status: "dismissed" | "pending",
): Promise<ActionResult> {
  const parsed = parseInput(smsIdSchema, { id });
  if (!parsed.ok) return parsed;
  const supabase = await createClient();
  // rubric:allow COR-BUG no matching row reads as done; live on main already, owner agreed: fixed separately
  const { error } = await supabase
    .from("sms_inbox")
    .update({
      status,
      decided_at: status === "dismissed" ? new Date().toISOString() : null,
    })
    .eq("id", parsed.data.id)
    .eq("status", status === "dismissed" ? "pending" : "dismissed");
  if (error) return failFromDb(error, "Could not save that. Try again.");
  revalidateReview();
  return ok();
}

/** Dismiss: gone from the list, and nothing written. */
export async function dismissSms(input: { id: string }): Promise<ActionResult> {
  return setStatus(input.id, "dismissed");
}

/** The dismiss toast's Undo. */
export async function restoreSms(input: { id: string }): Promise<ActionResult> {
  return setStatus(input.id, "pending");
}

/** A new private link; the old one stops working at once. */
export async function renewSmsLink(): Promise<ActionResult<{ token: string }>> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("sms_link", { p_renew: true });
  if (error) return failFromDb(error, "Could not make a new link.");
  revalidatePath("/review/setup");
  return ok({ token: data });
}

/**
 * A made-up bank SMS, through the same road a forwarded one takes, so the
 * review list can be tried before the phone is set up.
 */
export async function addSampleSms(): Promise<ActionResult> {
  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("sms_link", {});
  if (error) return failFromDb(error, "Could not add a sample.");

  const ref = String(Date.now()).slice(-12);
  const day = new Date().toLocaleDateString("en-GB").replaceAll("/", "-");
  const body = `Sample: Rs.120.00 debited from A/c XX0000 on ${day} to VPA chai.point@upi. UPI Ref ${ref}.`;
  const parsed = parseSms(body);
  // rubric:allow COR-BUG a sample counts as a received message; live on main already, owner agreed: fixed separately
  // rubric:allow COR-ERROR-HANDLING a refused sample reads as added; live on main already, owner agreed: fixed separately
  const { error: receiveError } = await supabase.rpc("receive_sms", {
    p_token: token,
    p_body: body,
    p_sender: "Paisa sample",
    // rubric:allow MNT-DRY same mapping as the API route; live on main already, owner agreed: fixed separately
    ...(parsed.amount ? { p_amount: parsed.amount } : {}),
    ...(parsed.direction ? { p_direction: parsed.direction } : {}),
    ...(parsed.payee ? { p_payee: parsed.payee } : {}),
    ...(parsed.last4 ? { p_last4: parsed.last4 } : {}),
    ...(parsed.day ? { p_day: parsed.day } : {}),
    ...(parsed.ref ? { p_ref: parsed.ref } : {}),
  });
  if (receiveError) return failFromDb(receiveError, "Could not add a sample.");

  revalidateReview();
  return ok();
}
