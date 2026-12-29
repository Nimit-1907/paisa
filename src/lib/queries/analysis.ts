import "server-only";

import { cache } from "react";

import { instantToLocal } from "@/lib/dates";
import { fromDb } from "@/lib/money";
import {
  bucketFor,
  comparablePeriod,
  comparedPeriod,
  listedCount,
  type Period,
  periodLength,
  type CalendarPrefs,
  periodContaining,
  shiftPeriod,
} from "@/lib/period";
import { addDays, dayDifference } from "@/lib/recurrence";
import type { SeriesRow } from "@/lib/replay";
import { getTintOf } from "@/lib/queries/categories";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type CategorySlice = {
  categoryId: string;
  name: string;
  icon: string | null;
  /** Kept while the old column exists; nothing reads it since Phase 14. */
  /** One of the eight tint keys, the donut slice and the legend tile. */
  tint: string | null;
  /** Minor units as text, an RSC payload cannot carry a BigInt. */
  total: string;
};

export type SeriesPoint = {
  /** `yyyy-mm-dd`: the first day of the bucket. */
  on: string;
  income: string;
  expense: string;
};

export type BalancePoint = {
  on: string;
  balance: string;
};

export type AnalysisData = {
  bucket: "day" | "month";
  categories: CategorySlice[];
  series: SeriesPoint[];
  balances: BalancePoint[];
  /** The selected kind's total across the period. */
  total: string;
  /**
   * The same total for the period before, for the change card. While the
   * period is running, only as many days of it as have passed of this one.
   */
  previousTotal: string;
  /** What the change card compares with: "1 to 18 Oct", "October", "2025". */
  previousLabel: string;
  /** Income and expense across the whole period, for the bar chart's legend. */
  incomeTotal: string;
  expenseTotal: string;
  /** Busiest bucket by the selected kind, or null when nothing was spent. */
  peak: { on: string; amount: string } | null;
  /** Days in the period. */
  days: number;
  /**
   * Days of it that have actually happened, which is what an average should
   * divide by: on the 14th, November's spending is spread over 14 days, not
   * over 30. Days before the first record do not count either: a year begun
   * in July has no January to spread it over.
   */
  daysElapsed: number;
};

export type AnalysisKind = Database["public"]["Enums"]["category_kind"];

/**
 * Everything the Analysis screen draws, for one period.
 *
 * Reads in parallel, all of them grouped in the database. Pulling the
 * rows back to add them up here would mean a year of records crossing the
 * wire to produce twelve numbers.
 *
 * The previous period is fetched for one figure, the change card, so it
 * asks only for the totals, not the breakdown.
 */
export async function getAnalysis({
  period,
  kind,
  accountId,
  today,
  timeZone,
  calendar,
}: {
  period: Period;
  kind: AnalysisKind;
  /** Null means every account that counts towards the total. */
  accountId: string | null;
  /** Today where the user is, `yyyy-mm-dd`. */
  today: string;
  timeZone: string;
  /** Week and month starts: decide which period came before this one. */
  calendar: CalendarPrefs;
}): Promise<AnalysisData> {
  const supabase = await createClient();
  const bucket = bucketFor(period);
  const before = comparablePeriod(period, today, calendar);

  const [categories, series, balances, previous, first, tintOf] =
    await Promise.all([
      supabase.rpc("category_totals", {
        p_from: period.from,
        p_to: period.to,
        p_kind: kind,
      }),
      supabase.rpc("period_series", {
        p_from: period.from,
        p_to: period.to,
        p_bucket: bucket,
      }),
      supabase.rpc("balance_series", {
        p_from: period.from,
        p_to: period.to,
        p_bucket: bucket,
        // Omitted rather than null: the argument has a default, and the
        // generated type says so.
        p_account_id: accountId ?? undefined,
      }),
      supabase.rpc("period_series", {
        p_from: before.from,
        p_to: before.to,
        // One bucket's worth of arithmetic is all the change card needs, and a
        // year of daily rows to produce one number is a waste of a query.
        // The bucket only decides the grouping; the rows are filtered by the
        // range either way, so one bucket a month is the cheapest way to get a
        // total that is exactly the same number.
        p_bucket: "month",
      }),
      getFirstRecordDay(timeZone),
      getTintOf(),
    ]);

  if (categories.error) throw new Error(categories.error.message);
  if (series.error) throw new Error(series.error.message);
  if (balances.error) throw new Error(balances.error.message);
  if (previous.error) throw new Error(previous.error.message);

  const slices: CategorySlice[] = categories.data.map((row) => ({
    categoryId: row.category_id,
    name: row.name,
    icon: row.icon,
    // The generator types a domain column as `unknown`.
    tint: tintOf(row.category_id, row.tint as string | null),
    total: fromDb(row.total).toString(),
  }));

  let incomeTotal = 0n;
  let expenseTotal = 0n;
  let peak: { on: string; amount: bigint } | null = null;

  const points: SeriesPoint[] = series.data.map((row) => {
    const income = fromDb(row.income);
    const expense = fromDb(row.expense);

    incomeTotal += income;
    expenseTotal += expense;

    const selected = kind === "income" ? income : expense;
    if (selected > 0n && (!peak || selected > peak.amount)) {
      peak = { on: row.bucket_start, amount: selected };
    }

    return {
      on: row.bucket_start,
      income: income.toString(),
      expense: expense.toString(),
    };
  });

  let previousTotal = 0n;
  for (const row of previous.data) {
    previousTotal += fromDb(kind === "income" ? row.income : row.expense);
  }

  const total = kind === "income" ? incomeTotal : expenseTotal;
  const busiest = peak as { on: string; amount: bigint } | null;

  return {
    bucket,
    categories: slices,
    series: points,
    balances: balances.data.map((row) => ({
      on: row.bucket_start,
      balance: fromDb(row.balance).toString(),
    })),
    total: total.toString(),
    previousTotal: previousTotal.toString(),
    previousLabel: comparedPeriod(before, today),
    incomeTotal: incomeTotal.toString(),
    expenseTotal: expenseTotal.toString(),
    peak: busiest
      ? { on: busiest.on, amount: busiest.amount.toString() }
      : null,
    days: periodLength(period),
    daysElapsed: elapsedDays(period, today, first),
  };
}

/**
 * How much of the period is behind us.
 *
 * A period in the past is over, so all of it counts; one that has not started
 * contributes nothing; the one we are in counts up to today.
 */
function elapsedDays(
  period: Period,
  today: string,
  first: string | null,
): number {
  if (today < period.from) return 0;

  const from = first && first > period.from ? first : period.from;
  const to = today > period.to ? period.to : today;
  return Math.max(0, dayDifference(from, to) + 1);
}

/** The most rows the API gives back at once. */
const PAGE = 1000;

/** The local day of the earliest record, or null while there is none. */
export const getFirstRecordDay = cache(
  async (timeZone: string): Promise<string | null> => {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("transactions")
      .select("occurred_at")
      .order("occurred_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (error) throw new Error(error.message);
    return data
      ? instantToLocal(data.occurred_at, timeZone).slice(0, 10)
      : null;
  },
);

export type PeriodSpending = {
  from: string;
  to: string;
  /** Minor units as text: it crosses to a client component. */
  spent: string;
};

/** The latest weeks, or every year with records, each with what went out. */
export async function getPeriodList(
  kind: "week" | "year",
  today: string,
  timeZone: string,
  calendar: CalendarPrefs,
): Promise<PeriodSpending[]> {
  const latest = periodContaining(kind, today, calendar);
  const count = listedCount(
    kind,
    today,
    kind === "year" ? await getFirstRecordDay(timeZone) : null,
  );
  const periods = Array.from({ length: count }, (_, index) =>
    shiftPeriod(latest, -index, calendar),
  );

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("period_series", {
    p_from: periods.at(-1)!.from,
    p_to: latest.to,
    // A year is January to December whatever day a month starts on
    // (`periodContaining`), so calendar months fit in it whole.
    p_bucket: kind === "week" ? "day" : "month",
  });
  if (error) throw new Error(error.message);

  return periods.map(({ from, to }) => {
    let spent = 0n;
    for (const row of data) {
      if (row.bucket_start >= from && row.bucket_start <= to) {
        spent += fromDb(row.expense);
      }
    }
    return { from, to, spent: spent.toString() };
  });
}

/** The accounts the balance line may be narrowed to. */
export async function getBalanceAccounts() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("accounts")
    .select("id, name, icon, tint")
    .eq("archived", false)
    .order("sort_order", { ascending: true });

  if (error) throw new Error(error.message);
  return data;
}

/** One tag's totals over a period. */
export type TagTotal = {
  id: string;
  name: string;
  /** Minor units as text: it crosses to a client component. */
  income: string;
  expense: string;
  /** How many of each, so a row counts what its amount adds up. */
  incomeRecords: number;
  expenseRecords: number;
};

/** What each tag came to over a span of local days. */
export async function getTagTotals(
  from: string,
  to: string,
): Promise<TagTotal[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("tag_totals", {
    p_from: from,
    p_to: to,
  });
  if (error) {
    // A card, not the screen: Analysis still shows without it.
    console.error("[analysis]", error.message);
    return [];
  }
  return data.map((row) => ({
    id: row.tag_id,
    name: row.name,
    income: fromDb(row.income).toString(),
    expense: fromDb(row.expense).toString(),
    incomeRecords: row.income_records,
    expenseRecords: row.expense_records,
  }));
}

/** Last week, for the recap at the top of Analysis. */
export type WeeklyRecap = {
  /** The week, `yyyy-mm-dd` both ends, as the user counts weeks. */
  from: string;
  to: string;
  /** Minor units as text: it crosses to a client component. */
  spent: string;
  /**
   * The average of the four weeks before, or "0" while the history does
   * not reach back that far: a part-covered window would read as a low
   * "usual" and every week as a jump.
   */
  usual: string;
  /** Where most of it went, or null. */
  top: { name: string; spent: string } | null;
};

/**
 * Last week's spending, against the four weeks before it. Null when last
 * week had nothing spent, or the lookup failed: the recap is an extra, and
 * Analysis shows without it.
 */
export async function getWeeklyRecap(
  today: string,
  weekStart: number,
  timeZone: string,
): Promise<WeeklyRecap | null> {
  const thisWeek = periodContaining("week", today, weekStart);
  const lastWeek = shiftPeriod(thisWeek, -1, weekStart);
  const before = {
    from: addDays(lastWeek.from, -28),
    to: addDays(lastWeek.from, -1),
  };

  const supabase = await createClient();
  const [last, prior, firstDay] = await Promise.all([
    supabase.rpc("category_totals", {
      p_from: lastWeek.from,
      p_to: lastWeek.to,
      p_kind: "expense",
    }),
    supabase.rpc("category_totals", {
      p_from: before.from,
      p_to: before.to,
      p_kind: "expense",
    }),
    getFirstRecordDay(timeZone),
  ]);

  if (last.error || prior.error) {
    // rubric:allow COR-SWALLOW an extra card on top of the screen, like the Tags card: Analysis shows without it, and the error is logged
    console.error("[analysis]", (last.error ?? prior.error)?.message);
    return null;
  }

  let spent = 0n;
  let top: { name: string; spent: bigint } | null = null;
  for (const row of last.data) {
    const total = fromDb(row.total);
    spent += total;
    if (!top || total > top.spent) top = { name: row.name, spent: total };
  }
  if (spent <= 0n) return null;

  // Four whole weeks of history, or no comparison yet.
  const covered = firstDay !== null && firstDay <= before.from;

  let priorSpent = 0n;
  if (covered) for (const row of prior.data) priorSpent += fromDb(row.total);

  return {
    from: lastWeek.from,
    to: lastWeek.to,
    spent: spent.toString(),
    usual: (priorSpent / 4n).toString(),
    top: top ? { name: top.name, spent: top.spent.toString() } : null,
  };
}

/** What each category came to on each day, or in each month, of a stretch. */
export async function getCategorySeries(
  period: Pick<Period, "from" | "to">,
  bucket: "day" | "month",
  kind: AnalysisKind,
): Promise<SeriesRow[]> {
  const supabase = await createClient();
  // The API returns a thousand rows at a time, and a busy month can pass it.
  const rows: SeriesRow[] = [];
  for (;;) {
    const { data, error } = await supabase
      .rpc("category_series", {
        p_from: period.from,
        p_to: period.to,
        p_bucket: bucket,
        p_kind: kind,
      })
      .order("bucket_start")
      .order("category_id")
      .range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error(error.message);
    for (const row of data) {
      rows.push({
        on: row.bucket_start,
        categoryId: row.category_id,
        total: fromDb(row.total).toString(),
      });
    }
    if (data.length < PAGE) return rows;
  }
}

/** Where a stretch of days went, biggest first. */
export async function getSpendingByCategory(
  from: string,
  to: string,
): Promise<CategorySlice[]> {
  const supabase = await createClient();
  const [{ data, error }, tintOf] = await Promise.all([
    supabase.rpc("category_totals", {
      p_from: from,
      p_to: to,
      p_kind: "expense",
    }),
    getTintOf(),
  ]);
  if (error) throw new Error(error.message);

  return data
    .map((row) => ({
      categoryId: row.category_id,
      name: row.name,
      icon: row.icon,
      tint: tintOf(row.category_id, row.tint as string | null),
      total: fromDb(row.total).toString(),
    }))
    .sort((a, b) => (BigInt(b.total) > BigInt(a.total) ? 1 : -1));
}
