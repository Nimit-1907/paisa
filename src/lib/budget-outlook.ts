import type { BudgetOutlook } from "@/components/budgets/budgets-screen";
import { billsStillDue, projectMonth, safePerDay } from "@/lib/budget-pace";
import { cycleBounds, cycleDayNumber } from "@/lib/cycle";
import type { BudgetMonth } from "@/lib/queries/budgets";
import type { RecurringRule } from "@/lib/recurring-rule";

/**
 * What the budget figure is called. With only some categories budgeted it is
 * not what is left to spend, only what is left of those budgets, and Home
 * and Budgets have to say so in the same words.
 */
export function budgetLeftLabel(wholeMonth: boolean): string {
  return wholeMonth ? "Left to spend" : "Left in budgets";
}

/**
 * The running month, looked ahead: the bills still due, what is safe to
 * spend a day once they are set aside, and where the month ends at this
 * pace.
 *
 * Here because Home and Budgets both say it, and two copies of the sum
 * would one day give two answers. Scoped like the Budgets hero: every
 * category under a month limit, budgeted categories otherwise.
 */
export function monthOutlook({
  data,
  recurringSpent,
  rules,
  today,
  year,
  month,
  startDay,
}: {
  data: Pick<BudgetMonth, "scope" | "lines" | "daysLeft">;
  recurringSpent: string;
  rules: RecurringRule[];
  today: string;
  year: number;
  month: number;
  startDay: number;
}): BudgetOutlook {
  const { days, endsOn } = cycleBounds(year, month, startDay);
  const budget = BigInt(data.scope.budget);
  const spent = BigInt(data.scope.spent);
  const billsDue = billsStillDue(
    rules,
    endsOn,
    data.scope.limited
      ? undefined
      : new Set(data.lines.map((line) => line.categoryId)),
  );
  const perDay = safePerDay({
    left: budget - spent,
    billsDue,
    daysLeft: data.daysLeft,
  });
  const projected = projectMonth({
    spent,
    recurringSpent: BigInt(recurringSpent),
    billsDue,
    daysElapsed: cycleDayNumber(today, startDay),
    daysInMonth: days,
  });
  return {
    billsDue: billsDue.toString(),
    perDay: perDay?.toString() ?? null,
    projected: projected?.toString() ?? null,
  };
}
