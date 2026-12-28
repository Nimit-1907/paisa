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
import { monthOutlook } from "@/lib/budget-outlook";
import { getRecurringRules } from "@/lib/queries/recurring";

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

  // Looking ahead, for the running month only.
  const outlook = rules
    ? monthOutlook({
        data,
        recurringSpent,
        rules,
        today,
        year: month.year,
        month: month.month,
        startDay,
      })
    : null;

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
