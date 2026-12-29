import { nextCalendarDay } from "@/lib/records-window";

/** What a list can be narrowed to, and so what its bars are about. */
export type Kind = "expense" | "income" | "transfer";

export type DaySums = Record<Kind, string>;

const none = (): Record<Kind, bigint> => ({
  expense: 0n,
  income: 0n,
  transfer: 0n,
});

const asText = (sums: Record<Kind, bigint>): DaySums => ({
  expense: sums.expense.toString(),
  income: sums.income.toString(),
  transfer: sums.transfer.toString(),
});

/** Records added up by kind, in all and for each local day. */
export function sumByDay(
  rows: readonly { type: Kind; amount: bigint; on: string }[],
): {
  totals: DaySums;
  counts: Record<Kind, number>;
  days: Record<string, DaySums>;
} {
  const totals = none();
  const counts = { expense: 0, income: 0, transfer: 0 };
  const days = new Map<string, Record<Kind, bigint>>();

  for (const row of rows) {
    totals[row.type] += row.amount;
    counts[row.type] += 1;
    const day = days.get(row.on) ?? none();
    day[row.type] += row.amount;
    days.set(row.on, day);
  }

  return {
    totals: asText(totals),
    counts,
    days: Object.fromEntries([...days].map(([on, sums]) => [on, asText(sums)])),
  };
}

/** Every day from one to the other, both included. */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let day = from; day <= to; day = nextCalendarDay(day)) days.push(day);
  return days;
}

/** The shortest a day with something on it is drawn: still a bar. */
const SHORTEST = 12;

/**
 * Bar heights as percents of the strip, and which are cut short.
 *
 * Scaled to an ordinary day, five times the median of the days that have
 * anything: one rent payment would press the other thirty flat. A day past
 * that goes to the top with a break drawn in it, so it never passes for one
 * that fits.
 */
export function barHeights(
  values: readonly number[],
): { height: number; cut: boolean }[] {
  const some = values.filter((value) => value > 0).sort((a, b) => a - b);
  const median = some[Math.floor(some.length / 2)] ?? 1;
  const top = Math.max(1, Math.min(some.at(-1) ?? 1, median * 5));
  return values.map((value) => ({
    height:
      value > 0 ? Math.max(SHORTEST, Math.min(100, (value / top) * 100)) : 0,
    cut: value > top,
  }));
}

/**
 * The busiest ordinary day: the 85th percentile of the days with spending,
 * for the taller chart on Insights.
 */
export function ordinaryPeak(values: number[]): number {
  const spending = values.filter((value) => value > 0).sort((a, b) => a - b);
  if (spending.length === 0) return 1;

  const index = Math.min(
    Math.floor(spending.length * 0.85),
    spending.length - 1,
  );

  return spending[index] || 1;
}
