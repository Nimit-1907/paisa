import {
  billsToCome,
  PROJECTION_MIN_DAYS,
  projectMonth,
} from "@/lib/budget-pace";
import { cycleBounds, cycleDayNumber } from "@/lib/cycle";
import { addDays, dayDifference } from "@/lib/recurrence";
import type { RecurringRule } from "@/lib/recurring-rule";

/** One category's running month, day by day. Minor units as text. */
export type CategoryDays = {
  /** Spent on each day of the month, the first day first. */
  spentOn: string[];
  /** How much of what is spent was a recurring payment. */
  recurringSpent: string;
  /** Payments still to come, by the day of the month they fall on. */
  bills: { day: number; amount: string }[];
};

/** The running month behind the day line on Budgets. */
export type MonthDays = {
  startsOn: string;
  /** How many days the month has. */
  count: number;
  /** Today as a day of the month, counting the first as 1. */
  today: number;
  /** The last day there is something to say about. */
  last: number;
  byCategory: Record<string, CategoryDays>;
};

/** Puts the month's rows and the rules still to run onto its days. */
export function monthDays({
  year,
  month,
  startDay,
  today,
  rows,
  recurring,
  rules,
}: {
  year: number;
  month: number;
  startDay: number;
  today: string;
  rows: { on: string; categoryId: string; total: string }[];
  recurring: Record<string, string>;
  rules: RecurringRule[];
}): MonthDays {
  const { startsOn, endsOn, days: count } = cycleBounds(year, month, startDay);
  const dayNumber = cycleDayNumber(today, startDay);
  const byCategory: Record<string, CategoryDays> = {};
  const of = (id: string) =>
    (byCategory[id] ??= {
      spentOn: Array.from({ length: count }, () => "0"),
      recurringSpent: recurring[id] ?? "0",
      bills: [],
    });

  for (const row of rows) {
    of(row.categoryId).spentOn[dayDifference(startsOn, row.on)] = row.total;
  }
  for (const bill of billsToCome(rules, endsOn)) {
    if (!bill.categoryId) continue;
    of(bill.categoryId).bills.push({
      // One that is late is still to come.
      day: Math.max(dayNumber + 1, dayDifference(startsOn, bill.on) + 1),
      amount: bill.amount.toString(),
    });
  }

  return {
    startsOn,
    count,
    today: dayNumber,
    // Too early to guess: only the days that have been.
    last: dayNumber < PROJECTION_MIN_DAYS ? dayNumber : count,
    byCategory,
  };
}

/** The date of one of the month's days, counting the first as 1. */
export function dateOf(month: MonthDays, day: number): string {
  return addDays(month.startsOn, day - 1);
}

/**
 * What a category comes to by a day of the running month: what it had spent
 * by then, or where this pace takes it with the bills due up to then. The
 * same sum as the month's own projection (`projectMonth`), ended early.
 */
export function spentByDay(
  month: MonthDays,
  categoryId: string,
  /** The month's total for the category, as the row shows it today. */
  spent: bigint,
  day: number,
): bigint {
  if (day === month.today) return spent;
  const days = month.byCategory[categoryId];
  if (!days) return spent;

  if (day < month.today) {
    return days.spentOn
      .slice(0, day)
      .reduce((sum, amount) => sum + BigInt(amount), 0n);
  }
  return (
    projectMonth({
      spent,
      recurringSpent: BigInt(days.recurringSpent),
      billsDue: days.bills
        .filter((bill) => bill.day <= day)
        .reduce((sum, bill) => sum + BigInt(bill.amount), 0n),
      daysElapsed: month.today,
      daysInMonth: day,
    }) ?? spent
  );
}
