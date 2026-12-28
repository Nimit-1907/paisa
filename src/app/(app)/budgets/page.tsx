import type { Metadata } from "next";

import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { BudgetsScreen } from "@/components/budgets/budgets-screen";
import { getMonthContext } from "@/lib/month-param";
import {
  getBudgetHints,
  getBudgetMonth,
  getBudgetableCategories,
} from "@/lib/queries/budgets";
import { localToday } from "@/lib/recurring-check";
import { billsStillDue, projectMonth, safePerDay } from "@/lib/budget-pace";
import { getRecurringRules } from "@/lib/queries/recurring";
import { cycleBounds, cycleDayNumber } from "@/lib/cycle";
import type { BudgetOutlook } from "@/components/budgets/budgets-screen";

export const metadata: Metadata = { title: "Budgets" };

const MONTH_LABEL = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  month: "long",
  year: "numeric",
});

export default async function BudgetsPage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  const { m } = await searchParams;
  const { month, timeZone, startDay } = await getMonthContext(m);

  // Days left and anything scheduled only mean something for the month the
  // user is actually living in.
  const isCurrentMonth =
    month.year === month.maxYear && month.month === month.maxMonth;

  // Strictly before the month we are in. A future month can have budgets,
  // "Apply to all future months" makes them, and nothing has been spent in
  // one yet, so "you stayed under budget" would be true of a month that has
  // not happened.
  const isPastMonth =
    month.year < month.maxYear ||
    (month.year === month.maxYear && month.month < month.maxMonth);

  const today = localToday(timeZone);

  const [budgetMonth, categories, hints, rules] = await Promise.all([
    getBudgetMonth({
      year: month.year,
      month: month.month,
      today,
      isCurrentMonth,
      startDay,
    }),
    getBudgetableCategories(),
    getBudgetHints(month.year, month.month),
    // Only the running month has bills still to come.
    isCurrentMonth ? getRecurringRules() : Promise.resolve(null),
  ]);

  // What the projection needs stays here; the rest goes to the screen.
  const { recurringSpent, ...data } = budgetMonth;
  const key = `${month.year}-${String(month.month).padStart(2, "0")}`;

  // Looking ahead, for the running month only: the bills still due, what is
  // safe to spend a day once they are set aside, and where the month ends at
  // this pace. Scoped like the hero: every category under a month limit,
  // budgeted categories otherwise.
  let outlook: BudgetOutlook | null = null;
  if (rules) {
    const { days, endsOn: monthEnd } = cycleBounds(
      month.year,
      month.month,
      startDay,
    );
    const budget = BigInt(data.scope.budget);
    const spent = BigInt(data.scope.spent);
    const billsDue = billsStillDue(
      rules,
      monthEnd,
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
    outlook = {
      billsDue: billsDue.toString(),
      perDay: perDay?.toString() ?? null,
      projected: projected?.toString() ?? null,
    };
  }

  return (
    <PageShell width="wide">
      <PageHeader
        title="Budgets"
        description="Monthly spending limits"
        monthNav={{ ...month, startDay }}
      />

      <BudgetsScreen
        month={key}
        monthLabel={MONTH_LABEL.format(new Date(`${key}-01T00:00:00Z`))}
        data={data}
        categories={categories}
        hints={hints}
        isPastMonth={isPastMonth}
        outlook={outlook}
      />
    </PageShell>
  );
}
