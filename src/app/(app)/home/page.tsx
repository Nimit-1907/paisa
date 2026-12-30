import type { Metadata } from "next";
import Link from "next/link";

import { AddAgain } from "@/components/home/add-again";
import { ComingUp } from "@/components/home/coming-up";
import { FirstRecord } from "@/components/home/first-record";
import { HomeRecords } from "@/components/home/home-records";
import { Landing } from "@/components/home/landing";
import { MonthCard } from "@/components/home/month-card";
import { RollingAmount } from "@/components/shared/rolling-amount";
import { WhereItWent } from "@/components/home/where-it-went";
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  ReceiptText,
  Target,
  TriangleAlert,
  Wallet,
} from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionHeader } from "@/components/shared/section-header";
import { Button } from "@/components/ui/button";
import { budgetLeftLabel, monthOutlook } from "@/lib/budget-outlook";
import { comingUp } from "@/lib/coming-up";
import { cycleBounds, cycleDayNumber } from "@/lib/cycle";
import { cardBills, debtsDue } from "@/lib/due-soon";
import { getMonthContext } from "@/lib/month-param";
import { monthRibbon } from "@/lib/month-ribbon";
import { comparedWith, expenseThrough } from "@/lib/month-trend";
import { overspent } from "@/lib/overspent";
import { getProfile } from "@/lib/profile";
import { getAccountsOverview, getQuickAdds } from "@/lib/queries/accounts";
import { getSpendingByCategory } from "@/lib/queries/analysis";
import { getBudgetMonth } from "@/lib/queries/budgets";
import { getPeople } from "@/lib/queries/people";
import { getRecurringRules } from "@/lib/queries/recurring";
import {
  getMonthBills,
  getMonthDays,
  getMonthSummary,
  getMonthTransactions,
  getTopSpends,
} from "@/lib/queries/transactions";
import { localToday } from "@/lib/recurring-check";
import { spendable } from "@/lib/spendable";

export const metadata: Metadata = { title: "Home" };

const MONTH = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  month: "long",
});

const key = (year: number, month: number) =>
  `${year}-${String(month).padStart(2, "0")}`;

const monthName = (year: number, month: number) =>
  MONTH.format(new Date(Date.UTC(year, month - 1, 1)));

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ m?: string }>;
}) {
  const { m } = await searchParams;
  const { month, timeZone, currency, startDay } = await getMonthContext(m);
  const { year, month: number } = month;
  const today = localToday(timeZone);
  const running = year === month.maxYear && number === month.maxMonth;
  const bounds = cycleBounds(year, number, startDay);
  const before =
    number === 1 ? { year: year - 1, month: 12 } : { year, month: number - 1 };
  const after =
    number === 12 ? { year: year + 1, month: 1 } : { year, month: number + 1 };

  const [
    accounts,
    summary,
    days,
    previousDays,
    bills,
    budget,
    rules,
    people,
    spending,
    records,
    quickAdds,
    profile,
  ] = await Promise.all([
    getAccountsOverview(),
    getMonthSummary(year, number),
    getMonthDays(year, number, startDay),
    getMonthDays(before.year, before.month, startDay),
    getMonthBills({ year, month: number, timeZone, startDay }),
    getBudgetMonth({
      year,
      month: number,
      today,
      isCurrentMonth: running,
      startDay,
    }),
    getRecurringRules(),
    getPeople(),
    getSpendingByCategory(bounds.startsOn, bounds.endsOn),
    getMonthTransactions({
      year,
      month: number,
      timeZone,
      decimals: currency.decimals,
      startDay,
      limit: 3,
    }),
    running ? getQuickAdds() : Promise.resolve([]),
    getProfile(),
  ]);

  // Not awaited: they show only once a category is opened.
  const top = spending.slice(0, 4);
  const spends = getTopSpends({
    categoryIds: top.map((category) => category.categoryId),
    year,
    month: number,
    timeZone,
    startDay,
  }).catch((thrown: unknown) => {
    console.error("[home]", thrown);
    return null;
  });

  const { total: available } = spendable(
    accounts.map((account) => ({
      archived: account.archived,
      includeInTotal: account.include_in_total,
      balance: account.balance,
    })),
  );

  const limit = BigInt(budget.scope.budget);
  const used = BigInt(budget.scope.spent);
  const left = limit - used;
  const outlook = running
    ? monthOutlook({
        data: budget,
        recurringSpent: budget.recurringSpent,
        rules,
        today,
        year,
        month: number,
        startDay,
      })
    : null;
  const perDay = BigInt(outlook?.perDay ?? "0");
  // Against Food's budget alone, every other purchase would look too much.
  const line = budget.scope.limited && perDay > 0n ? perDay.toString() : null;

  const coming = running
    ? comingUp({
        rules,
        others: [
          ...accounts
            .filter((account) => !account.archived)
            .flatMap((account) =>
              cardBills(
                [
                  {
                    name: account.name,
                    type: account.type,
                    due_day: account.due_day,
                    balance: account.balance.toString(),
                  },
                ],
                today,
              ).map((bill) => ({
                ...bill,
                href: `/accounts/${account.id}`,
              })),
            ),
          ...debtsDue(people).map((debt) => ({
            ...debt,
            href: "/lent-borrowed",
          })),
        ],
        today,
        endsOn: bounds.endsOn,
      })
    : null;

  const previous = expenseThrough(
    previousDays,
    running ? cycleDayNumber(today, startDay) : null,
    cycleBounds(before.year, before.month, startDay).startsOn,
  );
  const change = summary.expense - previous;
  const name = monthName(year, number);
  const shortfall = overspent({
    income: summary.income,
    expense: summary.expense,
    rules,
    endsOn: bounds.endsOn,
    running,
  });
  // A budget says what was planned, not what there is. Once more has gone
  // out than came in, or there is less than the budget still allows, keeping
  // to it is not the same as being safe.
  const safe = shortfall === null && available >= left;

  const nothing = records.rows.length === 0;
  const firstRun =
    running &&
    nothing &&
    previousDays.every((day) => day.expense === "0") &&
    profile?.first_record_seen === false;

  const hasBudget = limit > 0n;
  const card = hasBudget
    ? {
        label: running ? budgetLeftLabel(budget.scope.limited) : "Budget",
        figure: (left < 0n ? -left : left).toString(),
        words:
          left < 0n
            ? "over budget"
            : running
              ? budgetLeftLabel(budget.scope.limited).toLowerCase()
              : "under budget",
        over: left < 0n,
        note: budgetNote(),
      }
    : {
        label: "Available balance",
        figure: available.toString(),
        words: running ? "available" : "available today",
        isBalance: true,
      };

  function budgetNote() {
    if (!running) {
      const percent = Number((used * 100n) / limit);
      return left < 0n
        ? `${percent - 100 || "Under 1"}% more than the budget`
        : `${100 - percent}% of the budget kept`;
    }
    if (left < 0n) {
      const due = BigInt(outlook?.billsDue ?? "0");
      return due > 0n ? (
        <>
          <Amount value={due} whole /> in bills still to pay
        </>
      ) : (
        "All bills are paid"
      );
    }
    if (perDay === 0n) return "Nothing spare once bills are paid";
    return (
      <>
        <b className="font-semibold">
          <Amount value={perDay} whole /> a day
        </b>{" "}
        {safe ? "is safe, bills set aside" : "keeps to budget"}
      </>
    );
  }

  return (
    <PageShell width="wide" className="lg:max-w-[1040px]">
      <PageHeader
        title={name}
        description={
          running
            ? // Today is one of them, as it is in what a day may cost.
              budget.daysLeft === 1
              ? "Last day"
              : `${budget.daysLeft} days left`
            : String(year)
        }
        actions={
          <div className="flex">
            <Button variant="ghost" size="icon-touch" asChild>
              <Link
                href={`/home?m=${key(before.year, before.month)}`}
                aria-label="Previous month"
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </Link>
            </Button>
            {running ? null : (
              <Button variant="ghost" size="icon-touch" asChild>
                <Link
                  href={`/home?m=${key(after.year, after.month)}`}
                  aria-label="Next month"
                >
                  <ChevronRight className="size-5" aria-hidden="true" />
                </Link>
              </Button>
            )}
          </div>
        }
      />

      <Landing rows={records.rows}>
        <div className="grid lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-10">
          <div className="min-w-0">
            <MonthCard
              key={key(year, number)}
              {...card}
              ribbon={
                firstRun
                  ? null
                  : monthRibbon({
                      days,
                      bills,
                      dueOn: coming?.days,
                      today,
                    })
              }
              line={line}
              today={today}
            />

            {hasBudget ? (
              <Link
                href="/accounts"
                className="panel rounded-card mt-2 flex min-h-14 items-center gap-3 px-4"
              >
                <Wallet className="size-[22px] shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1">
                  <span data-home-balance="" className="font-semibold">
                    <RollingAmount value={available.toString()} />
                  </span>{" "}
                  <span className="text-text-secondary">
                    {running ? "available" : "available today"}
                  </span>
                </span>
                <ChevronRight
                  className="text-text-secondary size-[18px] shrink-0"
                  aria-hidden="true"
                />
              </Link>
            ) : firstRun ? null : (
              <Link
                href={running ? "/budgets" : `/budgets?m=${key(year, number)}`}
                className="panel rounded-card mt-2 flex min-h-14 items-center gap-3 px-4"
              >
                <Target className="size-[22px] shrink-0" aria-hidden="true" />
                <span className="min-w-0 flex-1 font-semibold">
                  Set a budget for {name}
                </span>
                <ChevronRight
                  className="text-text-secondary size-[18px] shrink-0"
                  aria-hidden="true"
                />
              </Link>
            )}

            {shortfall !== null ? (
              <Link
                href={
                  running
                    ? "/analysis"
                    : `/analysis?p=month&d=${bounds.startsOn}`
                }
                className="panel rounded-card mt-2 flex min-h-14 items-center gap-3 px-4 py-2"
              >
                <TriangleAlert
                  className="text-warning size-[22px] shrink-0"
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1 leading-snug">
                  <b className="font-semibold">
                    <Amount value={shortfall} whole /> more
                  </b>{" "}
                  out than in
                </span>
                <ChevronRight
                  className="text-text-secondary size-[18px] shrink-0"
                  aria-hidden="true"
                />
              </Link>
            ) : null}

            {firstRun ? <FirstRecord /> : null}

            {quickAdds.length > 0 && !firstRun ? (
              <div className="mt-4">
                <AddAgain quickAdds={quickAdds} />
              </div>
            ) : null}

            {coming && coming.bills.length > 0 ? (
              <div className="mt-4">
                <ComingUp
                  bills={coming.bills}
                  total={coming.total}
                  later={coming.later}
                  setAside={hasBudget && coming.total === outlook?.billsDue}
                  today={today}
                />
              </div>
            ) : null}
          </div>

          {firstRun ? null : (
            <div className="min-w-0">
              <section aria-label="Where it went" className="mt-4 lg:mt-0">
                <SectionHeader title="Where it went" />
                <div className="panel rounded-card px-4 pt-3 pb-1">
                  {previous > 0n ? (
                    <p className="text-text-secondary text-sm">
                      {change === 0n ? (
                        "Spent the same as "
                      ) : (
                        <>
                          <b className="text-text font-semibold">
                            <Amount
                              value={change < 0n ? -change : change}
                              whole
                            />{" "}
                            {change > 0n ? "more" : "less"}
                          </b>{" "}
                          spent than{" "}
                        </>
                      )}
                      {comparedWith(year, number, today, startDay, true)}
                    </p>
                  ) : null}
                  <dl className="grid grid-cols-2 border-b">
                    <div className="min-w-0 py-3 pr-2">
                      <dt className="text-text-secondary flex items-center gap-1 text-sm">
                        <ArrowDownLeft
                          className="size-[18px]"
                          aria-hidden="true"
                        />
                        Received
                      </dt>
                      <dd className="truncate text-xl font-semibold">
                        <RollingAmount value={summary.income.toString()} />
                      </dd>
                    </div>
                    <div className="min-w-0 py-3">
                      <dt className="text-text-secondary flex items-center gap-1 text-sm">
                        <ArrowUpRight
                          className="size-[18px]"
                          aria-hidden="true"
                        />
                        Spent
                      </dt>
                      <dd className="truncate text-xl font-semibold">
                        <RollingAmount value={summary.expense.toString()} />
                      </dd>
                      {hasBudget && budget.scope.limited ? (
                        <dd className="text-text-secondary text-sm">
                          of <Amount value={limit} whole />
                        </dd>
                      ) : null}
                    </div>
                  </dl>
                  <div>
                    {top.length > 0 ? (
                      <WhereItWent
                        key={key(year, number)}
                        categories={top.map((category) => ({
                          ...category,
                          tint: category.tint,
                        }))}
                        spends={spends}
                        today={today}
                      />
                    ) : (
                      <p className="text-text-secondary py-3">
                        {running
                          ? "Nothing spent yet this month."
                          : `Nothing spent in ${name}.`}
                      </p>
                    )}
                  </div>
                </div>
              </section>

              <section aria-label="Recent records" className="mt-4">
                <SectionHeader
                  title={running ? "Recent" : `Last records of ${name}`}
                  action={{
                    href: running
                      ? "/records"
                      : `/records?m=${key(year, number)}`,
                    label: "All activity",
                  }}
                />
                {nothing ? (
                  <EmptyState
                    icon={ReceiptText}
                    title={running ? "No records yet" : `Nothing in ${name}`}
                    description={
                      running
                        ? "Add what you spend or earn with the plus button, and it shows up here."
                        : "Nothing was recorded in this month."
                    }
                  />
                ) : (
                  <HomeRecords
                    rows={records.rows.map((row) => ({
                      ...row,
                      categoryTint: row.categoryTint,
                    }))}
                    today={today}
                  />
                )}
              </section>
            </div>
          )}
        </div>
      </Landing>
    </PageShell>
  );
}
