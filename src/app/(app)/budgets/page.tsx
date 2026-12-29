import type { Metadata } from "next";

import { PageShell } from "@/components/layout/page-shell";
import { BudgetsHeader } from "@/components/budgets/budgets-header";
import { BudgetsScreen } from "@/components/budgets/budgets-screen";
import { getMonthContext } from "@/lib/month-param";
import {
  getBudgetHints,
  getBudgetMonth,
  getBudgetableCategories,
} from "@/lib/queries/budgets";
import { localToday } from "@/lib/recurring-check";
import { monthDays } from "@/lib/budget-days";
import { monthOutlook } from "@/lib/budget-outlook";
import { cycleBounds } from "@/lib/cycle";
import { dateFormat } from "@/lib/date-format";
import { getCategorySeries } from "@/lib/queries/analysis";
import { getRecurringRules } from "@/lib/queries/recurring";

export const metadata: Metadata = { title: "Budgets" };

const MONTH = dateFormat({ timeZone: "UTC", month: "long" });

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

  const { startsOn, endsOn } = cycleBounds(month.year, month.month, startDay);

  const [budgetMonth, categories, hints, rules, series] = await Promise.all([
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
    // And only it has days to slide along.
    isCurrentMonth
      ? getCategorySeries({ from: startsOn, to: endsOn }, "day", "expense")
      : Promise.resolve([]),
  ]);

  // What the projection needs stays here; the rest goes to the screen.
  const { recurringSpent, recurringByCategory, ...data } = budgetMonth;
  const name = MONTH.format(new Date(Date.UTC(month.year, month.month - 1, 1)));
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
  const days = rules
    ? monthDays({
        year: month.year,
        month: month.month,
        startDay,
        today,
        rows: series,
        recurring: recurringByCategory,
        rules,
      })
    : null;

  return (
    <PageShell ground width="wide" className="lg:max-w-[1040px]">
      <BudgetsHeader {...month} startDay={startDay} />

      <BudgetsScreen
        month={key}
        monthLabel={
          month.year === month.maxYear ? name : `${name} ${month.year}`
        }
        data={data}
        categories={categories}
        hints={hints}
        isPastMonth={isPastMonth}
        outlook={outlook}
        days={days}
      />
    </PageShell>
  );
}
