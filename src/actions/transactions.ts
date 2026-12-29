"use server";

import { revalidatePath } from "next/cache";

import { z } from "zod";

import {
  type ActionResult,
  fail,
  failFromDb,
  ok,
  parseInput,
} from "@/lib/action-result";
import { requireUser } from "@/lib/auth-guard";
import { instantToLocal, localToInstant } from "@/lib/dates";
import { parseAmount } from "@/lib/amount";
import { budgetAlert } from "@/lib/budget-alert";
import { cycleBounds, cycleDayNumber, cycleOf } from "@/lib/cycle";
import { fromDb, toDb } from "@/lib/money";
import { localToday } from "@/lib/recurring-check";
import { currencyOf, getProfile } from "@/lib/profile";
import {
  type TransactionPage,
  getMonthTransactions,
  countMatches,
  getYearSpending,
  searchTransactions,
} from "@/lib/queries/transactions";
import {
  type CreateTransactionInput,
  type RestoreTransactionInput,
  type UpdateTransactionInput,
  createTransactionSchema,
  restoreTransactionSchema,
  type TransactionFilters,
  transactionFiltersSchema,
  moveTransactionsSchema,
  returnTransactionsSchema,
  transactionIdSchema,
  transactionIdsSchema,
  worthItSchema,
  updateTransactionSchema,
} from "@/lib/schemas/transactions";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/types/database";

const searchSchema = z.object({
  term: z.string().trim().min(1, "Type something to search for.").max(100),
});

const loadMoreSchema = z.object({
  year: z.number().int().min(1970).max(9999),
  month: z.number().int().min(1).max(12),
  offset: z.number().int().min(0).max(10_000),
  filters: transactionFiltersSchema.optional(),
});

/** Everything whose numbers move when a record does. */
function revalidateRecords() {
  revalidatePath("/home");
  revalidatePath("/records");
  revalidatePath("/analysis");
  revalidatePath("/budgets");
  revalidatePath("/accounts");
}

type Prepared = {
  amount: number;
  occurredAt: string;
  timeZone: string;
};

/**
 * Turns what the sheet collected into what the row needs.
 *
 * The amount arrives as the digits the field holds, "450" or "450.50", and
 * the time arrives as the wall clock the user saw, which only
 * their timezone can place on the calendar.
 */
async function prepare(
  amountText: string,
  occurredAtLocal: string,
): Promise<
  { ok: true; value: Prepared } | { ok: false; error: string; field?: string }
> {
  const profile = await getProfile();
  const currency = currencyOf(profile);
  const timeZone = profile?.timezone ?? "Asia/Kolkata";

  const calculated = parseAmount(amountText, currency.decimals);
  if (!calculated.ok) {
    return { ok: false, error: calculated.error, field: "amount" };
  }

  if (calculated.minor <= 0n) {
    return {
      ok: false,
      error: "An amount has to be more than zero.",
      field: "amount",
    };
  }

  const instant = localToInstant(occurredAtLocal, timeZone);
  if (!instant) {
    return { ok: false, error: "Pick a date and time.", field: "occurredAt" };
  }

  return {
    ok: true,
    value: {
      amount: toDb(calculated.minor),
      occurredAt: instant.toISOString(),
      timeZone,
    },
  };
}

export type SavedTransaction = {
  id: string;
  /**
   * Set when this save took its category past 80% or 100% of the month's
   * budget: the sentence for the toast. Creates only.
   */
  budgetAlert?: string | null;
};

export async function createTransaction(
  input: CreateTransactionInput,
): Promise<ActionResult<SavedTransaction>> {
  const parsed = parseInput(createTransactionSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const prepared = await prepare(parsed.data.amount, parsed.data.occurredAt);
  if (!prepared.ok) return fail(prepared.error, prepared.field);

  // One record, never a rule: repeating records are created and managed on
  // the Recurring screen, and nowhere else.
  const { data, error } = await supabase
    .from("transactions")
    .insert({
      user_id: user.id,
      type: parsed.data.type,
      amount: prepared.value.amount,
      account_id: parsed.data.accountId,
      to_account_id: parsed.data.toAccountId ?? null,
      category_id: parsed.data.categoryId ?? null,
      note: parsed.data.note ?? null,
      payee: parsed.data.payee || null,
      occurred_at: prepared.value.occurredAt,
    })
    .select("id")
    .single();

  if (error) return failFromDb(error, "Could not save the record.");

  if (parsed.data.tags?.length) {
    const tagged = await setTags(supabase, data.id, parsed.data.tags);
    if (!tagged.ok) {
      // A record saved without the tags asked for is not what was saved:
      // take it back out, and say so.
      const undone = await supabase
        .from("transactions")
        .delete()
        .eq("id", data.id);
      if (undone.error) {
        // It stayed: say so, or a retry would save it twice.
        console.error("[records]", undone.error.message);
        revalidateRecords();
        return fail(`Saved, but ${tagged.error.toLowerCase()}`, "tags");
      }
      return tagged;
    }
  }

  const budgetAlert =
    parsed.data.type === "expense" && parsed.data.categoryId
      ? await alertFor(
          supabase,
          parsed.data.categoryId,
          prepared.value.occurredAt,
          prepared.value.timeZone,
          fromDb(prepared.value.amount),
        )
      : null;

  revalidateRecords();
  return ok({ id: data.id, budgetAlert });
}

/** Sets a record's tags to exactly these names, making new tags as needed. */
async function setTags(
  supabase: Awaited<ReturnType<typeof createClient>>,
  transactionId: string,
  names: string[],
): Promise<{ ok: true } | { ok: false; error: string; field?: string }> {
  const { error } = await supabase.rpc("set_transaction_tags", {
    p_transaction_id: transactionId,
    p_names: names,
  });
  if (error) {
    if (error.code === "22023") {
      return {
        ok: false,
        error: "At most ten tags on a record.",
        field: "tags",
      };
    }
    console.error("[records]", error.message);
    return { ok: false, error: "Could not save the tags.", field: "tags" };
  }
  return { ok: true };
}

/**
 * The toast's sentence when this expense crossed 80% or 100% of its
 * category's budget for that month, or null. Never fails the save: a
 * missing alert is a missing sentence, logged and moved past.
 */
async function alertFor(
  supabase: Awaited<ReturnType<typeof createClient>>,
  categoryId: string,
  occurredAt: string,
  timeZone: string,
  amount: bigint,
): Promise<string | null> {
  const { data, error } = await supabase
    .rpc("budget_status", {
      p_category_id: categoryId,
      p_occurred_at: occurredAt,
    })
    .maybeSingle();

  if (error) {
    console.error("[records]", error.message);
    return null;
  }
  if (!data || data.budget === null) return null;

  const profile = await getProfile();
  const currency = currencyOf(profile);
  return budgetAlert({
    category: data.name,
    budget: fromDb(data.budget),
    spentAfter: fromDb(data.spent),
    amount,
    daysLeft: daysLeftIn(occurredAt, timeZone, profile?.month_start_day ?? 1),
    money: { symbol: currency.symbol, decimals: currency.decimals },
  });
}

/**
 * Days left in the month a record falls in, today included, when that month
 * is the one running; null for any other month, where "a day" means nothing.
 * A month here is the user's, from their start day.
 */
function daysLeftIn(
  occurredAt: string,
  timeZone: string,
  startDay: number,
): number | null {
  const today = localToday(timeZone);
  const day = instantToLocal(occurredAt, timeZone).slice(0, 10);
  const running = cycleOf(today, startDay);
  const recorded = cycleOf(day, startDay);
  if (running.year !== recorded.year || running.month !== recorded.month) {
    return null;
  }
  const { days } = cycleBounds(running.year, running.month, startDay);
  return days - cycleDayNumber(today, startDay) + 1;
}

export async function updateTransaction(
  input: UpdateTransactionInput,
): Promise<ActionResult<SavedTransaction>> {
  const parsed = parseInput(updateTransactionSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const prepared = await prepare(parsed.data.amount, parsed.data.occurredAt);
  if (!prepared.ok) return fail(prepared.error, prepared.field);

  const { data, error } = await supabase
    .from("transactions")
    .update({
      type: parsed.data.type,
      amount: prepared.value.amount,
      account_id: parsed.data.accountId,
      to_account_id: parsed.data.toAccountId ?? null,
      category_id: parsed.data.categoryId ?? null,
      note: parsed.data.note ?? null,
      payee: parsed.data.payee || null,
      occurred_at: prepared.value.occurredAt,
    })
    .eq("id", parsed.data.id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  // The type is still sent, and the database refuses it if it differs
  // (transactions_type_fixed): the edit sheet does not offer the change,
  // so this only fires for a request that did not come from it.
  if (error?.message.includes("type cannot be changed")) {
    console.error("[db]", error.message);
    return fail(
      "A record's type cannot be changed. Delete it and add a new one.",
      "type",
    );
  }
  if (error) return failFromDb(error, "Could not save the record.");
  if (!data) return fail("That record no longer exists.");

  // Sent by the sheet every time, so removing the last tag is a change too.
  if (parsed.data.tags) {
    const tagged = await setTags(supabase, data.id, parsed.data.tags);
    if (!tagged.ok) {
      revalidateRecords();
      return fail(`Saved, but ${tagged.error.toLowerCase()}`, "tags");
    }
  }

  revalidateRecords();
  return ok({ id: data.id });
}

export async function deleteTransaction(input: {
  id: string;
}): Promise<ActionResult<undefined>> {
  const parsed = parseInput(transactionIdSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", parsed.data.id)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) return failFromDb(error, "Could not delete the record.");
  if (!data) return fail("That record no longer exists.");

  revalidateRecords();
  return ok(undefined);
}

/**
 * "Worth it?" on a spend: worth it, a regret, or taking the tag off.
 *
 * Only a spend can carry it: the update is scoped to `type = 'expense'`,
 * and the database refuses it on anything else as well.
 */
export async function setWorthIt(input: {
  id: string;
  worthIt: boolean | null;
}): Promise<ActionResult<undefined>> {
  const parsed = parseInput(worthItSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { data, error } = await supabase
    .from("transactions")
    .update({ worth_it: parsed.data.worthIt })
    .eq("id", parsed.data.id)
    .eq("user_id", user.id)
    .eq("type", "expense")
    .select("id")
    .maybeSingle();

  if (error) return failFromDb(error, "Could not save that.");
  if (!data) return fail("That spend no longer exists.");

  revalidateRecords();
  return ok(undefined);
}

/**
 * Puts back a record the user has just deleted, id and all.
 *
 * Undo has to restore the same row rather than a copy: anything that
 * referenced it, a recurring rule, a link someone kept open, should still
 * point at the record they got back.
 */
export async function restoreTransaction(
  input: RestoreTransactionInput,
): Promise<ActionResult<SavedTransaction>> {
  const parsed = parseInput(restoreTransactionSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const prepared = await prepare(parsed.data.amount, parsed.data.occurredAt);
  if (!prepared.ok) return fail(prepared.error, prepared.field);

  const { data, error } = await supabase
    .from("transactions")
    .insert({
      id: parsed.data.id,
      user_id: user.id,
      type: parsed.data.type,
      amount: prepared.value.amount,
      account_id: parsed.data.accountId,
      to_account_id: parsed.data.toAccountId ?? null,
      category_id: parsed.data.categoryId ?? null,
      note: parsed.data.note ?? null,
      occurred_at: prepared.value.occurredAt,
      recurring_rule_id: parsed.data.recurringRuleId ?? null,
      // Only a spend carries it; anything else restores without.
      worth_it:
        parsed.data.type === "expense" ? (parsed.data.worthIt ?? null) : null,
    })
    .select("id")
    .single();

  if (error) return failFromDb(error, "Could not undo that.");

  revalidateRecords();
  return ok({ id: data.id });
}

/**
 * The next page of a month's records.
 *
 * A Server Action rather than a route handler: the client already has the
 * month and the filters, and this keeps one validated path to the query
 * instead of a second public URL that would need its own guard.
 */
export async function loadMoreTransactions(input: {
  year: number;
  month: number;
  offset: number;
  filters?: TransactionFilters;
}): Promise<ActionResult<TransactionPage>> {
  const parsed = parseInput(loadMoreSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const profile = await getProfile();
  const currency = currencyOf(profile);

  try {
    const page = await getMonthTransactions({
      year: parsed.data.year,
      month: parsed.data.month,
      timeZone: profile?.timezone ?? "Asia/Kolkata",
      decimals: currency.decimals,
      filters: parsed.data.filters,
      startDay: profile?.month_start_day ?? 1,
      offset: parsed.data.offset,
    });

    return ok(page);
  } catch (thrown) {
    console.error("[records]", thrown);
    return fail("Could not load more records.");
  }
}

/** What a search returns, with the amounts as strings for the client. */
export type SearchPayload = {
  rows: Awaited<ReturnType<typeof searchTransactions>>["rows"];
  /** What each row was found by: amount, note, category or account. */
  reasons: Awaited<ReturnType<typeof searchTransactions>>["reasons"];
  /** How many match in all, which can be more than `rows.length`. */
  matchCount: number;
  hasMore: boolean;
  /** Minor units as text, a BigInt cannot cross this boundary. */
  income: string;
  expense: string;
};

/**
 * Search every month at once, for the full-screen search.
 *
 * A Server Action rather than a route handler: the search overlay is the
 * only caller, and a second public URL would need its own guard for no gain.
 */
export async function searchRecords(input: {
  term: string;
}): Promise<ActionResult<SearchPayload>> {
  const parsed = parseInput(searchSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  try {
    const { decimals } = currencyOf(await getProfile());
    const result = await searchTransactions(parsed.data.term, decimals);

    return ok({
      rows: result.rows,
      reasons: result.reasons,
      matchCount: result.matchCount,
      hasMore: result.hasMore,
      income: result.income.toString(),
      expense: result.expense.toString(),
    });
  } catch (thrown) {
    console.error("[records]", thrown);
    return fail("Could not search your records. Check your connection.");
  }
}

/** How many records a search would find, and what they come to. */
export async function countRecords(input: {
  term: string;
}): Promise<ActionResult<{ count: number; income: string; expense: string }>> {
  const parsed = parseInput(searchSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  try {
    const { decimals } = currencyOf(await getProfile());
    const found = await countMatches(parsed.data.term, decimals);
    return ok({
      count: found.count,
      income: found.income.toString(),
      expense: found.expense.toString(),
    });
  } catch (thrown) {
    console.error("[records]", thrown);
    return fail("Could not count those records.");
  }
}

/** What went out in each month of a year, for the month picker. */
export async function loadYearSpending(input: {
  year: number;
}): Promise<ActionResult<string[]>> {
  const parsed = parseInput(
    z.object({ year: z.number().int().min(1970).max(9999) }),
    input,
  );
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  try {
    const profile = await getProfile();
    return ok(
      await getYearSpending(parsed.data.year, profile?.month_start_day ?? 1),
    );
  } catch (thrown) {
    console.error("[records]", thrown);
    return fail("Could not load the months.");
  }
}

/**
 * Deletes records, one or many, and hands them back whole (payee and tags
 * included) for Undo to put back exactly as they were.
 */
export async function deleteTransactions(input: {
  ids: string[];
}): Promise<ActionResult<{ deleted: number; undo: Json }>> {
  const parsed = parseInput(transactionIdsSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { data, error } = await supabase.rpc("delete_transactions", {
    p_ids: parsed.data.ids,
  });
  if (error) return failFromDb(error, "Could not delete those records.");

  const deleted = Array.isArray(data) ? data.length : 0;
  if (deleted === 0) return fail("Those records no longer exist.");

  revalidateRecords();
  return ok({ deleted, undo: data });
}

/** Undo for deleteTransactions: the records back, tags and all. */
export async function restoreTransactions(input: {
  undo: Json;
}): Promise<ActionResult<{ restored: number }>> {
  if (!Array.isArray(input.undo) || input.undo.length > 500) {
    return fail("Could not undo that.");
  }

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { data, error } = await supabase.rpc("restore_transactions", {
    p_rows: input.undo,
  });
  if (error) return failFromDb(error, "Could not undo that.");

  revalidateRecords();
  return ok({ restored: Number(data ?? 0) });
}

/**
 * Moves records to another account. A transfer moves its From side; one
 * whose To is that account already is left alone, since a transfer cannot
 * go from an account to itself.
 */
export async function moveTransactions(input: {
  ids: string[];
  accountId: string;
}): Promise<ActionResult<{ moved: number; stayed: number }>> {
  const parsed = parseInput(moveTransactionsSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { data, error } = await supabase.rpc("move_transactions", {
    p_ids: parsed.data.ids,
    p_account_id: parsed.data.accountId,
  });
  if (error?.code === "P0002") {
    return fail("That account is not available any more.");
  }
  if (error) return failFromDb(error, "Could not move those records.");

  const counts = (data ?? {}) as { moved?: number; stayed?: number };
  revalidateRecords();
  return ok({ moved: counts.moved ?? 0, stayed: counts.stayed ?? 0 });
}

/** Undo of a move: each record back to its own account, in one go. */
export async function returnTransactions(input: {
  moves: { id: string; accountId: string }[];
}): Promise<ActionResult<{ returned: number }>> {
  const parsed = parseInput(returnTransactionsSchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { data, error } = await supabase.rpc("return_transactions", {
    p_moves: parsed.data.moves.map((move) => ({
      id: move.id,
      account_id: move.accountId,
    })),
  });
  if (error) return failFromDb(error, "Could not undo that.");

  revalidateRecords();
  return ok({ returned: Number(data ?? 0) });
}
