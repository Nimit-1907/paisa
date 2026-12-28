import type { Metadata } from "next";
import Link from "next/link";

import { HomeQuickAdds, HomeRecords } from "@/components/home/home-lists";
import { MonthRibbon } from "@/components/home/month-ribbon";
import {
  ArrowDownLeft,
  ArrowUpRight,
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  ReceiptText,
  TriangleAlert,
} from "@/components/icons";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { ProgressBar } from "@/components/shared/progress-bar";
import { SectionHeader } from "@/components/shared/section-header";
import { Button } from "@/components/ui/button";
import { monthOutlook } from "@/lib/budget-outlook";
import { cycleBounds, cycleDayNumber } from "@/lib/cycle";
import { cardBills, debtsDue, dueSoon, dueText } from "@/lib/due-soon";
import { getMonthContext } from "@/lib/month-param";
import { dailyBudget, monthRibbon } from "@/lib/month-ribbon";
import { comparedWith, expenseThrough } from "@/lib/month-trend";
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
} from "@/lib/queries/transactions";
import { localToday } from "@/lib/recurring-check";
import { readAgain } from "@/lib/read-again";
import { spendable } from "@/lib/spendable";

export const metadata: Metadata = { title: "Home" };

const MONTH = new Intl.DateTimeFormat("en-IN", {
  timeZone: "UTC",
  month: "long",
});

/** How far ahead "due this week" looks. */
const DUE_DAYS = 7;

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
    categories,
    records,
    quickAdds,
  ] = await Promise.all([
    readAgain(() => getAccountsOverview()),
    readAgain(() => getMonthSummary(year, number)),
    readAgain(() => getMonthDays(year, number, startDay)),
    readAgain(() => getMonthDays(before.year, before.month, startDay)),
    readAgain(() => getMonthBills({ year, month: number, timeZone, startDay })),
    readAgain(() =>
      getBudgetMonth({
        year,
        month: number,
        today,
        isCurrentMonth: running,
        startDay,
      }),
    ),
    readAgain(() => getRecurringRules()),
    readAgain(() => getPeople()),
    readAgain(() => getSpendingByCategory(bounds.startsOn, bounds.endsOn)),
    readAgain(() =>
      getMonthTransactions({
        year,
        month: number,
        timeZone,
        decimals: currency.decimals,
        startDay,
        limit: 4,
      }),
    ),
    running ? readAgain(getQuickAdds) : Promise.resolve([]),
  ]);

  const { total: available, count: counted } = spendable(
    accounts.map((account) => ({
      archived: account.archived,
      includeInTotal: account.include_in_total,
      balance: account.balance,
    })),
  );

  const due = running
    ? dueSoon(
        [
          ...rules,
          ...cardBills(
            accounts
              .filter((account) => !account.archived)
              .map((account) => ({
                name: account.name,
                type: account.type,
                due_day: account.due_day,
                balance: account.balance.toString(),
              })),
            today,
          ),
          ...debtsDue(people),
        ],
        today,
        DUE_DAYS,
      )
    : null;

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
  const line = dailyBudget({
    wholeMonth: budget.scope.limited,
    budget: limit,
    commitments:
      BigInt(budget.recurringSpent) + BigInt(outlook?.billsDue ?? "0"),
    days: bounds.days,
  });
  const over = budget.lines
    .map((entry) => ({
      name: entry.name,
      by: BigInt(entry.spent) - BigInt(entry.budget),
    }))
    .filter((entry) => entry.by > 0n)
    .sort((a, b) => (b.by > a.by ? 1 : -1))[0];

  const previous = expenseThrough(
    previousDays,
    running ? cycleDayNumber(today, startDay) : null,
    cycleBounds(before.year, before.month, startDay).startsOn,
  );
  const change = summary.expense - previous;
  const name = monthName(year, number);
  const top = categories.slice(0, 3);
  const biggest = BigInt(top[0]?.total ?? "0");
  const daysLeft = budget.daysLeft;

  return (
    <PageShell width="wide" className="lg:max-w-[1040px]">
      <PageHeader
        title={name}
        description={
          running
            ? `${daysLeft} ${daysLeft === 1 ? "day" : "days"} left`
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

      <div className="grid gap-4 lg:grid-cols-[1.1fr_1fr] lg:items-start lg:gap-6">
        <div className="min-w-0 space-y-4">
          <section
            aria-label="Available balance"
            className="bg-hero text-on-hero rounded-hero p-5"
          >
            <p className="text-sm">
              {running ? "Right now" : `Right now, not in ${name}`}
            </p>
            <p className="text-[40px] leading-[1.15] font-semibold tracking-[-0.025em] break-words">
              <Amount value={available} whole />{" "}
              <span className="text-lg font-medium tracking-normal">
                available
              </span>
            </p>
            <p className="mt-1 text-sm">
              In {counted} {counted === 1 ? "account" : "accounts"}
            </p>
            <MonthRibbon
              key={key(year, number)}
              ribbon={monthRibbon({ days, bills, today })}
              line={line?.toString() ?? null}
              today={today}
            />
          </section>

          <Link
            href={running ? "/budgets" : `/budgets?m=${key(year, number)}`}
            className="bg-surface rounded-card hoverable:bg-surface-muted block p-4"
          >
            {limit > 0n ? (
              <>
                <span className="flex items-center justify-between gap-3">
                  <span className="min-w-0">
                    <span
                      className={`text-[28px] leading-tight font-semibold tracking-[-0.02em] ${left < 0n ? "text-expense" : ""}`}
                    >
                      <Amount value={left < 0n ? -left : left} whole />
                    </span>{" "}
                    <span className="text-text-secondary">
                      {left < 0n
                        ? "over budget"
                        : running
                          ? "left to spend"
                          : "under budget"}
                    </span>
                  </span>
                  <ChevronRight
                    className="text-text-secondary size-5 shrink-0"
                    aria-hidden="true"
                  />
                </span>
                <ProgressBar
                  className="mt-3"
                  percent={Number((used * 1000n) / limit) / 10}
                  label={`${name} budget used`}
                />
                {outlook?.perDay && BigInt(outlook.perDay) > 0n ? (
                  <span className="text-text-secondary mt-3 block text-sm">
                    About <Amount value={BigInt(outlook.perDay)} whole /> a day
                    is safe, with bills set aside.
                  </span>
                ) : null}
                {over ? (
                  <span className="text-expense mt-2 flex items-center gap-1.5 text-sm font-semibold">
                    <TriangleAlert
                      className="size-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="min-w-0 truncate">{over.name}</span>
                    <span className="shrink-0">
                      {running ? "is" : "went"} <Amount value={over.by} whole />{" "}
                      over
                    </span>
                  </span>
                ) : null}
              </>
            ) : (
              <span className="flex items-center justify-between gap-3">
                <span>
                  <span className="block font-semibold">
                    Set a budget for {name}
                  </span>
                  <span className="text-text-secondary block text-sm">
                    See what is left, and what a day can cost.
                  </span>
                </span>
                <ChevronRight
                  className="text-text-secondary size-5 shrink-0"
                  aria-hidden="true"
                />
              </span>
            )}
          </Link>

          <dl className="bg-surface rounded-card grid grid-cols-2 gap-4 p-4">
            {[
              {
                label: "Received",
                value: summary.income,
                icon: ArrowDownLeft,
              },
              { label: "Spent", value: summary.expense, icon: ArrowUpRight },
            ].map(({ label, value, icon: Icon }) => (
              <div key={label} className="min-w-0">
                <dt className="text-text-secondary flex items-center gap-1.5 text-sm">
                  <Icon className="size-4" aria-hidden="true" />
                  {label}
                </dt>
                <dd className="mt-0.5 truncate text-xl font-semibold">
                  <Amount value={value} whole />
                </dd>
              </div>
            ))}
          </dl>

          {due ? (
            <Link
              href="/recurring"
              className="bg-surface rounded-card hoverable:bg-surface-muted flex min-h-16 items-center gap-3 px-4 py-3"
            >
              <span className="bg-surface-muted rounded-control flex size-10 shrink-0 items-center justify-center">
                <CalendarClock className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">
                  {dueText(due, today)}
                </span>
                <span className="text-text-secondary block text-sm">
                  <Amount value={BigInt(due.total)} whole />{" "}
                  {due.count === 1 ? "to pay" : "in all"}
                </span>
              </span>
              <ChevronRight
                className="text-text-secondary size-5 shrink-0"
                aria-hidden="true"
              />
            </Link>
          ) : null}

          <HomeQuickAdds quickAdds={quickAdds} />
        </div>

        <div className="min-w-0 space-y-6">
          {top.length > 0 ? (
            <section aria-label="Where it went" className="space-y-3">
              <SectionHeader
                title="Where it went"
                action={{ href: "/analysis", label: "Insights" }}
              />
              <div className="bg-surface rounded-card space-y-4 p-4">
                {previous > 0n ? (
                  <p className="font-semibold">
                    {change === 0n ? (
                      "The same as"
                    ) : (
                      <>
                        <Amount value={change < 0n ? -change : change} whole />{" "}
                        {change > 0n ? "more" : "less"} than
                      </>
                    )}{" "}
                    {comparedWith(year, number, today, startDay)}
                  </p>
                ) : null}
                <ul className="space-y-3">
                  {top.map((category) => (
                    <li key={category.categoryId}>
                      <span className="flex justify-between gap-3">
                        <span className="min-w-0 truncate font-semibold">
                          {category.name}
                        </span>
                        <span className="shrink-0 font-semibold">
                          <Amount value={BigInt(category.total)} whole />
                        </span>
                      </span>
                      <span
                        aria-hidden="true"
                        className="bg-bar-muted mt-2 block h-2 overflow-hidden rounded-full"
                      >
                        <span
                          className="bg-accent block h-full rounded-full"
                          style={{
                            width: `${biggest > 0n ? Number((BigInt(category.total) * 100n) / biggest) : 0}%`,
                          }}
                        />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>
          ) : null}

          <section aria-label="Recent records" className="space-y-1">
            <SectionHeader
              title={running ? "Recent" : `Last records of ${name}`}
              action={{
                href: running ? "/records" : `/records?m=${key(year, number)}`,
                label: "All activity",
              }}
            />
            {records.rows.length > 0 ? (
              <HomeRecords rows={records.rows} />
            ) : (
              <EmptyState
                icon={ReceiptText}
                title={running ? "No records yet" : `Nothing in ${name}`}
                description={
                  running
                    ? "Add what you spend or earn with the plus button, and it shows up here."
                    : "Nothing was recorded in this month."
                }
              />
            )}
          </section>
        </div>
      </div>
    </PageShell>
  );
}
