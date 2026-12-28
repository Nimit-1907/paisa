import type { Metadata } from "next";

import { PageShell } from "@/components/layout/page-shell";
import { RecordsScreen } from "@/components/records/records-screen";
import { toAccountOptions, toCategoryOptions } from "@/lib/entry-options";
import { countFilters } from "@/lib/filter-summary";
import { parseFilters } from "@/lib/filter-params";
import { getMonthContext } from "@/lib/month-param";
import { getActiveAccounts } from "@/lib/queries/accounts";
import { getActiveCategories } from "@/lib/queries/categories";
import {
  getMonthDays,
  getMonthRegret,
  getMonthSummary,
  getMonthTransactions,
  getRecordTotals,
} from "@/lib/queries/transactions";
import { rangeLabel } from "@/lib/records-window";
import { cycleBounds, cycleDayNumber } from "@/lib/cycle";
import { type DueRule, dueSoon } from "@/lib/due-soon";
import { nextDueDate } from "@/lib/card-due";
import { getPeople } from "@/lib/queries/people";
import { getRecurringRules } from "@/lib/queries/recurring";
import { expenseThrough } from "@/lib/month-trend";
import { localToday } from "@/lib/recurring-check";
import { transactionFiltersSchema } from "@/lib/schemas/transactions";

export const metadata: Metadata = { title: "Records" };

/*
 * No loading.tsx, on purpose. Records is where every session starts, and a
 * Suspense boundary here held the month's hero figure back until React
 * revealed it after hydration, which was the screen's largest paint. See
 * `components/layout/list-screen-skeleton.tsx`.
 */

export default async function RecordsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const single = Object.fromEntries(
    Object.entries(params).map(([key, value]) => [
      key,
      Array.isArray(value) ? value[0] : value,
    ]),
  );

  const { month, timeZone, currency, startDay } = await getMonthContext(
    single.m,
  );

  // Parsed through the same schema the actions use, so a hand-edited URL
  // cannot reach the query with something the filters do not allow.
  const parsedFilters = transactionFiltersSchema.safeParse(
    parseFilters(single),
  );
  const filters = parsedFilters.success ? parsedFilters.data : {};

  const activeFilterCount = countFilters(filters);

  // The month the user is actually in, which compares itself with the same
  // days of last month rather than the whole of it.
  const isCurrentMonth =
    month.year === month.maxYear && month.month === month.maxMonth;
  const today = localToday(timeZone);

  const previousMonth = {
    year: month.month === 1 ? month.year - 1 : month.year,
    month: month.month === 1 ? 12 : month.month - 1,
  };

  // A From or To date shows that range instead of the month on screen.
  const range =
    filters.from || filters.to
      ? { label: rangeLabel(filters.from, filters.to, today) }
      : null;

  const [
    page,
    summary,
    previousDays,
    regret,
    monthDays,
    accounts,
    categories,
    totals,
    rules,
    people,
  ] = await Promise.all([
    getMonthTransactions({
      year: month.year,
      month: month.month,
      timeZone,
      decimals: currency.decimals,
      filters,
      startDay,
    }),
    getMonthSummary(month.year, month.month),
    // Last month day by day, for the trend pill on the month card. Already
    // in the same Promise.all, so it costs no extra round trip.
    getMonthDays(previousMonth.year, previousMonth.month, startDay),
    // What was marked "not worth it", for the line on the month card.
    getMonthRegret(month.year, month.month),
    // The shape of the month, for the bars on the card.
    getMonthDays(month.year, month.month, startDay),
    getActiveAccounts().then((result) => result.rows),
    getActiveCategories(),
    // What the list adds up to with its filters, by day and in all: the
    // hero over a filtered list and every day's total read from this.
    getRecordTotals({
      year: month.year,
      month: month.month,
      timeZone,
      decimals: currency.decimals,
      filters,
      startDay,
    }),
    // What is due in the next few days, for the line under the card. Only
    // on the running month with nothing filtered: anywhere else the line
    // would be about a different list from the one on screen.
    isCurrentMonth && !range && activeFilterCount === 0
      ? getRecurringRules()
      : Promise.resolve(null),
    // What you owe people, for the same line when it falls due.
    isCurrentMonth && !range && activeFilterCount === 0
      ? getPeople()
      : Promise.resolve([]),
  ]);

  // On the month you are in, last month counts only as far as this one has
  // gone: the 1st to the 17th against the 1st to the 17th, not all 31. With
  // a payday start, the same number of days from the start of each.
  const previousExpense = expenseThrough(
    previousDays,
    isCurrentMonth ? cycleDayNumber(today, startDay) : null,
    cycleBounds(previousMonth.year, previousMonth.month, startDay).startsOn,
  );

  // The header and the month card are rendered by the screen
  // rather than here: the header collapses the card into a one-line summary
  // once it scrolls away, which means it has to know where the card ends.
  return (
    // Reading width, and on a wide screen room for the record panel too.
    <PageShell className="lg:max-w-[1200px]">
      <RecordsScreen
        year={month.year}
        month={month.month}
        timeZone={timeZone}
        rows={page.rows}
        hasMore={page.hasMore}
        summary={{
          income: summary.income.toString(),
          expense: summary.expense.toString(),
          net: summary.net.toString(),
        }}
        monthDays={monthDays}
        previousExpense={previousExpense.toString()}
        regret={regret.toString()}
        monthKey={`${month.year}-${String(month.month).padStart(2, "0")}`}
        accounts={toAccountOptions(accounts)}
        categories={toCategoryOptions(categories)}
        filters={filters}
        activeFilterCount={activeFilterCount}
        today={today}
        monthNav={{ ...month, startDay }}
        startDay={startDay}
        range={range}
        due={
          rules
            ? dueSoon(
                [...rules, ...cardBills(accounts, today), ...debtsDue(people)],
                today,
              )
            : null
        }
        totals={{
          income: totals.income.toString(),
          expense: totals.expense.toString(),
          records: totals.records,
        }}
      />
    </PageShell>
  );
}

/**
 * Card bills as the due line counts them: what each card owes, due on its
 * next due day. Cards with no due day, or nothing owed, have no bill.
 */
function cardBills(
  accounts: {
    name: string;
    type: string;
    due_day: number | null;
    balance: string | null;
  }[],
  today: string,
): DueRule[] {
  return accounts
    .filter(
      (account) =>
        account.type === "card" &&
        account.due_day !== null &&
        account.balance !== null &&
        BigInt(account.balance) < 0n,
    )
    .map((account) => ({
      type: "expense" as const,
      amount: (-BigInt(account.balance!)).toString(),
      note: `${account.name} bill`,
      categoryName: null,
      active: true,
      dueOn: nextDueDate(account.due_day!, today),
    }));
}

/**
 * Money you owe people with a settle-by date: due like a bill, for what is
 * due on that date rather than everything owed to them.
 */
function debtsDue(
  people: {
    name: string;
    owed: string;
    dueOn: string | null;
    dueAmount: string | null;
  }[],
): DueRule[] {
  return people
    .filter(
      (person) =>
        person.dueOn !== null &&
        person.dueAmount !== null &&
        BigInt(person.owed) < 0n,
    )
    .map((person) => ({
      type: "expense" as const,
      amount: person.dueAmount!,
      note: `Pay ${person.name} back`,
      categoryName: null,
      active: true,
      dueOn: person.dueOn,
    }));
}
