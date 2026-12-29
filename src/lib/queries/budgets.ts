import "server-only";

import { fromDb } from "@/lib/money";
import { cycleBounds, cycleDayNumber, cycleOf } from "@/lib/cycle";
import type { MonthLeft } from "@/lib/sheet-data";
import { getTintOf } from "@/lib/queries/categories";
import { createClient } from "@/lib/supabase/server";

export type BudgetLine = {
  categoryId: string;
  name: string;
  icon: string | null;
  /** One of the eight Phase 14 tint keys. */
  tint: string | null;
  /**
   * The limit this month, minor units as text (an RSC payload cannot carry
   * a BigInt): the amount set, plus or minus what earlier months rolled
   * into it, never below zero.
   */
  budget: string;
  spent: string;
  /** The amount as set, which the sheet edits. */
  base: string;
  /** What earlier months rolled in: above zero left, below zero overspent. */
  carry: string;
  /** Whether this month's leftover rolls into the next. */
  rollover: boolean;
};

export type BudgetMonth = {
  lines: BudgetLine[];
  totalBudget: string;
  /** Spent in budgeted categories only, the number the top card compares. */
  totalSpent: string;
  /** Spent across every expense category, budgeted or not. */
  monthExpense: string;
  /** Days remaining in the month, today included. Zero outside this month. */
  daysLeft: number;
  /**
   * How much of the month has gone, 0–100, today included: the share of a
   * budget you could have spent by now and still be on track. 100 for a
   * month that is over, null for one that has not begun.
   */
  pace: number | null;
  /**
   * The limit for the whole month, minor units as text, or null when none is
   * set. With one, the hero compares every expense with it.
   */
  monthLimit: string | null;
  /**
   * What the hero compares, decided once: everything spent against the
   * month limit when there is one, budgeted categories against the sum of
   * their budgets otherwise. Minor units as text.
   */
  scope: { limited: boolean; budget: string; spent: string };
  /** Whether last month had any budgets to copy. */
  previousHasBudgets: boolean;
};

type SummaryCategory = {
  category_id: string;
  name: string;
  icon: string | null;
  tint: string | null;
  total: number | string;
};

const monthStart = (year: number, month: number) =>
  `${year}-${String(month).padStart(2, "0")}-01`;

/**
 * Everything the Budgets screen shows for one month.
 *
 * Spent comes from `month_summary`, the same RPC the Records strip and
 * Analysis use, so a category's number cannot disagree with itself across two
 * screens, which is the kind of difference nobody can explain afterwards.
 */
/**
 * A month as the server page needs it: everything the screen shows, plus
 * what recurring rules posted this month in the hero's scope, which only
 * the projection uses and which the page keeps out of the client's props.
 */
export type BudgetMonthWithBills = BudgetMonth & {
  recurringSpent: string;
  /** The same, for each category that has any. */
  recurringByCategory: Record<string, string>;
};

export async function getBudgetMonth({
  year,
  month,
  today,
  isCurrentMonth,
  startDay = 1,
}: {
  year: number;
  month: number;
  /** Today where the user is, `yyyy-mm-dd`. */
  today: string;
  isCurrentMonth: boolean;
  /** The day a month starts on; 1 is the calendar month. */
  startDay?: number;
}): Promise<BudgetMonthWithBills> {
  const supabase = await createClient();
  const start = monthStart(year, month);

  const previous = monthStart(
    month === 1 ? year - 1 : year,
    month === 1 ? 12 : month - 1,
  );

  const [
    budgets,
    summary,
    limit,
    recurring,
    previousBudgets,
    previousLimit,
    carries,
    tintOf,
  ] = await Promise.all([
    supabase
      .from("budgets")
      .select(
        "category_id, amount, rollover, category:categories(name, icon, tint, archived)",
      )
      .eq("month", start),
    supabase.rpc("month_summary", { p_month: start }).maybeSingle(),
    supabase
      .from("month_budgets")
      .select("amount")
      .eq("month", start)
      .maybeSingle(),
    supabase.rpc("month_recurring_spent", { p_month: start }),
    // Only budgets copying would bring: archived categories are skipped.
    supabase
      .from("budgets")
      .select("id, category:categories!inner(archived)", {
        count: "exact",
        head: true,
      })
      .eq("month", previous)
      .eq("category.archived", false),
    supabase
      .from("month_budgets")
      .select("id", { count: "exact", head: true })
      .eq("month", previous),
    supabase.rpc("budget_carry", { p_month: start }),
    getTintOf(),
  ]);

  if (budgets.error) throw new Error(budgets.error.message);
  if (summary.error) throw new Error(summary.error.message);
  if (limit.error) throw new Error(limit.error.message);
  if (recurring.error) throw new Error(recurring.error.message);
  if (previousBudgets.error) throw new Error(previousBudgets.error.message);
  if (previousLimit.error) throw new Error(previousLimit.error.message);
  if (carries.error) throw new Error(carries.error.message);

  const carryByCategory = new Map(
    carries.data.map((row) => [row.category_id, fromDb(row.carry)]),
  );

  const spentByCategory = new Map<string, bigint>();

  for (const row of (summary.data?.categories ?? []) as SummaryCategory[]) {
    spentByCategory.set(row.category_id, fromDb(row.total));
  }

  type BudgetRow = {
    category_id: string;
    amount: number;
    rollover: boolean;
    category: {
      name: string;
      icon: string | null;
      tint: string | null;
      archived: boolean;
    } | null;
  };

  let totalBudget = 0n;
  let totalSpent = 0n;

  const decorated = (budgets.data as unknown as BudgetRow[]).map((row) => {
    const base = fromDb(row.amount);
    const carry = carryByCategory.get(row.category_id) ?? 0n;
    const amount = base + carry > 0n ? base + carry : 0n;
    const spent = spentByCategory.get(row.category_id) ?? 0n;

    totalBudget += amount;
    totalSpent += spent;

    return {
      // Worked out once rather than inside the comparator, which would do it
      // O(n log n) times.
      // A budget overspent down to nothing is over with the first rupee.
      ratio:
        amount > 0n
          ? Number((spent * 1000n) / amount)
          : spent > 0n
            ? Number.MAX_SAFE_INTEGER
            : 0,
      line: {
        categoryId: row.category_id,
        name: row.category?.name ?? "Category",
        icon: row.category?.icon ?? null,
        tint: tintOf(row.category_id, row.category?.tint),
        budget: amount.toString(),
        spent: spent.toString(),
        base: base.toString(),
        carry: carry.toString(),
        rollover: row.rollover,
      },
    };
  });

  // Worst first: the one about to go over is the one worth reading.
  const lines: BudgetLine[] = decorated
    .sort((a, b) => b.ratio - a.ratio || a.line.name.localeCompare(b.line.name))
    .map((entry) => entry.line);

  // The month as the user counts it: from their start day.
  const cycle = cycleBounds(year, month, startDay);
  const dayNumber = cycleDayNumber(today, startDay);

  const budgeted = new Set(lines.map((line) => line.categoryId));
  let recurringSpent = 0n;
  const recurringByCategory: Record<string, string> = {};
  for (const row of recurring.data) {
    if (row.category_id) {
      recurringByCategory[row.category_id] = fromDb(row.spent).toString();
    }
    if (limit.data || (row.category_id && budgeted.has(row.category_id))) {
      recurringSpent += fromDb(row.spent);
    }
  }

  return {
    lines,
    monthLimit: limit.data ? fromDb(limit.data.amount).toString() : null,
    recurringSpent: recurringSpent.toString(),
    recurringByCategory,
    scope: limit.data
      ? {
          limited: true,
          budget: fromDb(limit.data.amount).toString(),
          spent: fromDb(summary.data?.total_expense ?? 0).toString(),
        }
      : {
          limited: false,
          budget: totalBudget.toString(),
          spent: totalSpent.toString(),
        },
    previousHasBudgets:
      (previousBudgets.count ?? 0) + (previousLimit.count ?? 0) > 0,
    totalBudget: totalBudget.toString(),
    totalSpent: totalSpent.toString(),
    monthExpense: fromDb(summary.data?.total_expense ?? 0).toString(),
    daysLeft: isCurrentMonth ? cycle.days - dayNumber + 1 : 0,
    pace: isCurrentMonth
      ? (dayNumber / cycle.days) * 100
      : cycle.startsOn < today
        ? 100
        : null,
  };
}

/**
 * What the running month's limit has left: the same limit and the same
 * total expense `getBudgetMonth` compares when a month limit is set, so Add
 * Record and Budgets cannot disagree. Null without one, or if it cannot be
 * read: the sheet then talks about the account instead.
 */
export async function getMonthLeft(
  today: string,
  startDay: number,
): Promise<MonthLeft | null> {
  const supabase = await createClient();
  const { year, month } = cycleOf(today, startDay);
  const start = monthStart(year, month);
  const [limit, summary] = await Promise.all([
    supabase
      .from("month_budgets")
      .select("amount")
      .eq("month", start)
      .maybeSingle(),
    supabase.rpc("month_summary", { p_month: start }).maybeSingle(),
  ]);

  const error = limit.error ?? summary.error;
  if (error) {
    console.error("[records]", error.message);
    return null;
  }
  if (!limit.data) return null;

  const { startsOn, endsOn } = cycleBounds(year, month, startDay);
  return {
    left: (
      fromDb(limit.data.amount) - fromDb(summary.data?.total_expense ?? 0)
    ).toString(),
    startsOn,
    endsOn,
  };
}

/** The expense categories a budget may be set on. */
export async function getBudgetableCategories() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("categories")
    .select("id, name, icon, tint")
    .eq("kind", "expense")
    .eq("archived", false)
    .order("sort_order", { ascending: true });

  if (error) throw new Error(error.message);
  return data;
}

export type BudgetHint = {
  categoryId: string;
  /** Minor units as text. */
  lastMonth: string;
  threeMonthAverage: string;
};

/**
 * What this category has actually cost, for suggesting a limit.
 *
 * Last month and the three-month average, both straight from the rows. The
 * rounding to a number somebody would choose, ₹8,000 rather than ₹7,842,
 * happens at the edge, next to the currency's decimal places.
 */
export async function getBudgetHints(
  year: number,
  month: number,
): Promise<BudgetHint[]> {
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("budget_hints", {
    p_month: monthStart(year, month),
  });

  // Never fatal: the sheet still works, it just stops offering to help.
  if (error) {
    console.error("[budgets]", error.message);
    return [];
  }

  return (data ?? []).map((row) => ({
    categoryId: row.category_id,
    lastMonth: fromDb(row.last_month).toString(),
    threeMonthAverage: fromDb(row.three_month_average).toString(),
  }));
}
