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
import { toDb, tryToMinor } from "@/lib/money";
import { currencyOf, getProfile } from "@/lib/profile";
import {
  APPLY_FORWARD_MONTHS,
  budgetMonthOnlySchema,
  deleteBudgetSchema,
  monthStartOf,
  type SetBudgetInput,
  setBudgetSchema,
  setMonthLimitSchema,
} from "@/lib/schemas/budgets";
import { createClient } from "@/lib/supabase/server";

/** Budgets move the Budgets screen, and nothing else reads them. */
function revalidateBudgets() {
  revalidatePath("/budgets");
  revalidatePath("/analysis");
}

/**
 * Sets one category's budget for a month.
 *
 * `applyForward` carries the amount into the months after this one, stopping
 * at the first month that was set to something else, the database does that
 * walk in one statement, because a run of months half-written is worse than
 * one not written at all.
 */
export async function setBudget(
  input: SetBudgetInput,
): Promise<ActionResult<{ monthsWritten: number }>> {
  const parsed = parseInput(setBudgetSchema, input);
  if (!parsed.ok) return parsed;

  const start = monthStartOf(parsed.data.month);
  const currency = currencyOf(await getProfile());
  const minor = tryToMinor(parsed.data.amount, currency.decimals);

  if (minor === null) return fail("That is not an amount.", "amount");
  if (minor <= 0n) {
    return fail("A budget has to be more than zero.", "amount");
  }

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { data, error } = await supabase.rpc("set_budget", {
    p_category_id: parsed.data.categoryId,
    p_month: start,
    p_amount: toDb(minor),
    p_apply_forward: parsed.data.applyForward,
    p_horizon: APPLY_FORWARD_MONTHS,
    p_rollover: parsed.data.rollover,
  });

  if (error) {
    // 23514 is the budgets trigger refusing an income category, 42501 a
    // category that is not the caller's.
    if (error.code === "23514") {
      return fail("Budgets are for expense categories only.", "categoryId");
    }
    if (error.code === "42501") {
      return fail("That category is not available any more.", "categoryId");
    }
    if (error.code === "22023") {
      return fail("A budget has to be more than zero.", "amount");
    }
    return failFromDb(error, "Could not save the budget.");
  }

  revalidateBudgets();
  return ok({ monthsWritten: Number(data ?? 1) });
}

export async function deleteBudget(input: {
  categoryId: string;
  month: string;
}): Promise<ActionResult<undefined>> {
  const parsed = parseInput(deleteBudgetSchema, input);
  if (!parsed.ok) return parsed;

  const start = monthStartOf(parsed.data.month);
  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { data, error } = await supabase
    .from("budgets")
    .delete()
    .eq("category_id", parsed.data.categoryId)
    .eq("month", start)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error) return failFromDb(error, "Could not remove the budget.");
  if (!data) return fail("That budget is already gone.");

  revalidateBudgets();
  return ok(undefined);
}

/**
 * Sets the limit for a whole month: one row per month, replaced when the
 * month already has one.
 */
export async function setMonthLimit(input: {
  month: string;
  amount: string;
}): Promise<ActionResult<undefined>> {
  const parsed = parseInput(setMonthLimitSchema, input);
  if (!parsed.ok) return parsed;

  const currency = currencyOf(await getProfile());
  const minor = tryToMinor(parsed.data.amount, currency.decimals);
  if (minor === null) return fail("That is not an amount.", "amount");
  if (minor <= 0n) return fail("A limit has to be more than zero.", "amount");

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { error } = await supabase.from("month_budgets").upsert(
    {
      user_id: user.id,
      month: monthStartOf(parsed.data.month),
      amount: toDb(minor),
    },
    { onConflict: "user_id,month" },
  );

  if (error) return failFromDb(error, "Could not save the limit.");

  revalidateBudgets();
  return ok(undefined);
}

/** Removes a month's limit; the screen goes back to its category budgets. */
export async function removeMonthLimit(input: {
  month: string;
}): Promise<ActionResult<undefined>> {
  const parsed = parseInput(budgetMonthOnlySchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { error } = await supabase
    .from("month_budgets")
    .delete()
    .eq("month", monthStartOf(parsed.data.month))
    .eq("user_id", user.id);

  if (error) return failFromDb(error, "Could not remove the limit.");

  revalidateBudgets();
  return ok(undefined);
}

/**
 * Copies last month's budgets, and its month limit, into a month for every
 * category that has none there yet. Nothing already set is overwritten.
 */
export async function copyLastMonthBudgets(input: {
  month: string;
}): Promise<ActionResult<{ copied: number; limit: boolean | null }>> {
  const parsed = parseInput(budgetMonthOnlySchema, input);
  if (!parsed.ok) return parsed;

  const supabase = await createClient();
  const user = await requireUser(supabase);
  if (!user.ok) return user;

  const { data, error } = await supabase.rpc(
    "copy_budgets_from_previous_month",
    { p_month: monthStartOf(parsed.data.month) },
  );

  if (error) return failFromDb(error, "Could not copy last month's budgets.");

  // Written: the screen is stale whatever happens next.
  revalidateBudgets();

  // The function counts category budgets; whether a month limit came along
  // is read back, so the toast can say what actually happened. A failed
  // read is not a failed copy: the answer is then "not known".
  const { data: limit, error: limitError } = await supabase
    .from("month_budgets")
    .select("id")
    .eq("month", monthStartOf(parsed.data.month))
    .maybeSingle();
  if (limitError) console.error("[budgets]", limitError.message);

  return ok({
    copied: Number(data ?? 0),
    limit: limitError ? null : limit !== null,
  });
}
