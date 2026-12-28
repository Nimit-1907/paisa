"use server";

import { revalidatePath } from "next/cache";

import {
  type ActionResult,
  fail,
  failFromDb,
  ok,
  parseInput,
} from "@/lib/action-result";
import { requireUser } from "@/lib/auth-guard";
import { localToInstant } from "@/lib/dates";
import { DEFAULT_TIME_ZONE } from "@/lib/month-param";
import { toDb, tryToMinor } from "@/lib/money";
import { currencyOf, getProfile } from "@/lib/profile";
import { localToday } from "@/lib/recurring-check";
import {
  type RecordDebtInput,
  movementIdSchema,
  personHistorySchema,
  recordDebtSchema,
  renamePersonSchema,
  settleDebtSchema,
} from "@/lib/schemas/people";
import { getPersonHistory } from "@/lib/queries/people";
import { createClient } from "@/lib/supabase/server";

/** Lending moves an account's balance, so every balance screen is stale. */
function revalidatePeople() {
  revalidatePath("/lent-borrowed");
  revalidatePath("/accounts");
  revalidatePath("/home");
  revalidatePath("/records");
  revalidatePath("/analysis");
}

/**
 * Midday on a local day, as the instant to store: far enough from midnight
 * that no time zone rounding moves it to the next or previous day. Today
 * itself is "now", so a lend made this afternoon sorts after this morning's.
 */
function instantFor(day: string, timeZone: string): string | null {
  if (day === localToday(timeZone)) return new Date().toISOString();
  return localToInstant(`${day}T12:00`, timeZone)?.toISOString() ?? null;
}

/** "I lent" or "I borrowed". */
export async function recordDebt(
  input: RecordDebtInput,
): Promise<ActionResult<{ personId: string }>> {
  const parsed = parseInput(recordDebtSchema, input);
  if (!parsed.ok) return parsed;

  const profile = await getProfile();
  const timeZone = profile?.timezone ?? DEFAULT_TIME_ZONE;
  const minor = tryToMinor(parsed.data.amount, currencyOf(profile).decimals);
  if (minor === null || minor <= 0n) {
    return fail("An amount has to be more than zero.", "amount");
  }
  const occurredAt = instantFor(parsed.data.on, timeZone);
  if (!occurredAt) return fail("Pick a date.", "on");

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  if (!parsed.data.personId && !parsed.data.personName?.trim()) {
    return fail("Who was it?", "personName");
  }

  // The person, new or not, and the movement in one transaction.
  const { data: personId, error } = await supabase.rpc("record_debt", {
    p_person_id: parsed.data.personId ?? null,
    p_person_name: parsed.data.personName ?? null,
    p_kind: parsed.data.direction,
    p_amount: toDb(minor),
    p_account_id: parsed.data.accountId,
    p_occurred_at: occurredAt,
    p_due_on: parsed.data.dueOn || null,
    p_note: parsed.data.note || null,
  });

  if (error) {
    if (error.code === "42501") {
      return fail("That account is not available any more.", "accountId");
    }
    return failFromDb(error, "Could not save that.");
  }

  revalidatePeople();
  return ok({ personId: String(personId) });
}

/**
 * Settles part or all of what is owed. Which way the money goes follows
 * from who owes whom: they pay you back, or you pay them.
 */
export async function settleDebt(input: {
  personId: string;
  amount: string;
  accountId: string;
}): Promise<ActionResult<{ settled: boolean }>> {
  const parsed = parseInput(settleDebtSchema, input);
  if (!parsed.ok) return parsed;

  const profile = await getProfile();
  const minor = tryToMinor(parsed.data.amount, currencyOf(profile).decimals);
  if (minor === null || minor <= 0n) {
    return fail("An amount has to be more than zero.", "amount");
  }

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { data: left, error } = await supabase.rpc("settle_debt", {
    p_person_id: parsed.data.personId,
    p_amount: toDb(minor),
    p_account_id: parsed.data.accountId,
  });

  if (error) {
    if (error.code === "22023") return fail("Nothing is owed either way.");
    if (error.code === "22003") {
      return fail("That is more than is owed.", "amount");
    }
    if (error.code === "P0002")
      return fail("They are not in your list any more.");
    if (error.code === "42501") {
      return fail("That account is not available any more.", "accountId");
    }
    return failFromDb(error, "Could not settle that.");
  }

  revalidatePeople();
  return ok({ settled: Number(left ?? 0) === 0 });
}

/** Takes one movement back, for a mistake. */
export async function deleteDebtMovement(input: {
  id: string;
}): Promise<ActionResult<undefined>> {
  const parsed = parseInput(movementIdSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { data, error } = await supabase
    .from("debt_movements")
    .delete()
    .eq("id", parsed.data.id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) return failFromDb(error, "Could not delete that.");
  if (!data) return fail("That is already gone.");

  revalidatePeople();
  return ok(undefined);
}

/** Fixes a name typed wrong. */
export async function renamePerson(input: {
  id: string;
  name: string;
}): Promise<ActionResult<undefined>> {
  const parsed = parseInput(renamePersonSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { error } = await supabase
    .from("people")
    .update({ name: parsed.data.name })
    .eq("id", parsed.data.id)
    .eq("user_id", user.id);

  if (error) {
    if (error.code === "23505") {
      return fail("Someone else already has that name.", "name");
    }
    return failFromDb(error, "Could not rename them.");
  }

  revalidatePeople();
  return ok(undefined);
}

/** A page of one person's history, for their sheet. */
export async function loadPersonHistory(input: {
  personId: string;
  /** The last movement shown, by its instant and id. */
  before?: { at: string; id: string };
}): Promise<ActionResult<Awaited<ReturnType<typeof getPersonHistory>>>> {
  const parsed = parseInput(personHistorySchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  try {
    return ok(await getPersonHistory(parsed.data.personId, parsed.data.before));
  } catch (thrown) {
    console.error("[people]", thrown);
    return fail("Could not load their history.");
  }
}
