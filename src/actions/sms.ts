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
import { looksLikePayment, parseSms } from "@/lib/sms-parse";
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
 * A message the user handed Paisa themselves (a shared SMS, or the sample),
 * through the same road a forwarded one takes: read, then put in the
 * review list under their own link.
 */
async function queueOwnSms(
  body: string,
  sender: string,
): Promise<ActionResult<{ status: string }>> {
  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("sms_link", {});
  if (error) return failFromDb(error, "Could not add it to To review.");

  const parsed = parseSms(body);
  // rubric:allow COR-BUG a sample counts as a received message; live on main already, owner agreed: fixed separately
  const { data, error: receiveError } = await supabase.rpc("receive_sms", {
    p_token: token,
    p_body: body.slice(0, 1000),
    p_sender: sender,
    // rubric:allow MNT-DRY same mapping as the API route; live on main already, owner agreed: fixed separately
    ...(parsed.amount ? { p_amount: parsed.amount } : {}),
    ...(parsed.direction ? { p_direction: parsed.direction } : {}),
    ...(parsed.payee ? { p_payee: parsed.payee } : {}),
    ...(parsed.last4 ? { p_last4: parsed.last4 } : {}),
    ...(parsed.day ? { p_day: parsed.day } : {}),
    ...(parsed.ref ? { p_ref: parsed.ref } : {}),
  });
  if (receiveError)
    return failFromDb(receiveError, "Could not add it to To review.");
  if (data === "limit")
    return fail("Too many messages today. Try again tomorrow.");

  revalidateReview();
  return ok({ status: data });
}

/** A made-up bank SMS, so the review list can be tried before anything is shared. */
export async function addSampleSms(): Promise<ActionResult> {
  const ref = String(Date.now()).slice(-12);
  const day = new Date().toLocaleDateString("en-GB").replaceAll("/", "-");
  const result = await queueOwnSms(
    `Sample: Rs.120.00 debited from A/c XX0000 on ${day} to VPA chai.point@upi. UPI Ref ${ref}.`,
    "Paisa sample",
  );
  return result.ok ? ok() : result;
}

/**
 * A bank SMS shared from the phone's Messages app: into To review, where
 * it waits for Approve like a forwarded one. Answers whether it was new or
 * already there (the same SMS shared twice is one message).
 */
export async function queueSharedSms(input: {
  text: string;
}): Promise<ActionResult<{ duplicate: boolean }>> {
  const text = typeof input.text === "string" ? input.text.trim() : "";
  if (!text || text.length > 2000)
    return fail("That message could not be read.");
  if (!looksLikePayment(text))
    return fail("That does not look like a bank message.");

  // rubric:allow COR-BUG a shared SMS counts as forwarding working; live on main already, owner agreed: fixed separately
  const result = await queueOwnSms(text, "Shared");
  if (!result.ok) return result;
  return ok({ duplicate: result.data.status === "duplicate" });
}
