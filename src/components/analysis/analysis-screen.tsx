"use client";

import * as React from "react";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import {
  type BalanceAccount,
  BalanceLine,
} from "@/components/analysis/balance-line";
import { CategoryList } from "@/components/analysis/category-list";
import { PeriodBars } from "@/components/analysis/period-bars";
import { PeriodTotals } from "@/components/analysis/period-totals";
import { SpendingCalendar } from "@/components/analysis/spending-calendar";
import { TagTotals } from "@/components/analysis/tag-totals";
import { WeeklyRecapCard } from "@/components/analysis/weekly-recap";
import { ChartPie } from "@/components/icons";
import { AddRecordButton } from "@/components/records/add-record-button";
import { EmptyState } from "@/components/shared/empty-state";
import { SectionHeader } from "@/components/shared/section-header";
import {
  type CalendarPrefs,
  type Period,
  periodContains,
  periodTitle,
  prefsOf,
} from "@/lib/period";
import type {
  AnalysisData,
  TagTotal,
  WeeklyRecap,
} from "@/lib/queries/analysis";
import { cn } from "@/lib/utils";

/**
 * Insights under its header: the answer, then where, when, the balance and
 * the tags, one white card each.
 *
 * All of it is one period and one side of the ledger, both in the URL. The
 * numbers come from the same rows Activity lists, grouped in the database.
 */
export function AnalysisScreen({
  period,
  kind,
  data,
  accounts,
  tags,
  recap,
  accountId,
  today,
  calendar,
}: {
  period: Period;
  kind: "income" | "expense";
  data: AnalysisData;
  accounts: BalanceAccount[];
  /** Each tag's totals over the period. */
  tags: TagTotal[];
  /** Last week against a usual one, or null when there is nothing to say. */
  recap: WeeklyRecap | null;
  accountId: string | null;
  today: string;
  /** Week and month starts, as the user counts them. */
  calendar: CalendarPrefs;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // The pressed total lights up at once; its numbers follow.
  const [chosen, setChosen] = React.useOptimistic(kind);

  function chooseKind(next: "income" | "expense") {
    if (next === chosen) return;
    const search = new URLSearchParams(params.toString());
    search.set("t", next);
    React.startTransition(() => {
      setChosen(next);
      router.replace(`${pathname}?${search.toString()}`, { scroll: false });
    });
  }

  /**
   * Activity on this side and these dates. `m` puts it on the month they
   * start in, `from` and `to` carry the exact window, so it lists precisely
   * the records the figure was added up from.
   */
  function recordsHref(
    more: Record<string, string>,
    from = period.from,
    to = period.to,
  ) {
    return `/records?${new URLSearchParams({
      m: from.slice(0, 7),
      type: kind,
      from,
      to,
      ...more,
    }).toString()}`;
  }

  const running = periodContains(period, today);
  // Beside a year or a range, last week is about something else.
  const lastWeek =
    recap &&
    running &&
    kind === "expense" &&
    (period.kind === "month" || period.kind === "week") ? (
      <WeeklyRecapCard recap={recap} />
    ) : null;

  if (BigInt(data.incomeTotal) === 0n && BigInt(data.expenseTotal) === 0n) {
    return (
      <>
        {/* The 1st of a month has nothing yet, and last week all the same. */}
        {lastWeek}
        <EmptyState
          icon={ChartPie}
          title={`Nothing in ${periodTitle(period, today)}`}
          description="Add a record and this fills in: what you spent, on what, and on which days."
          action={<AddRecordButton />}
        />
      </>
    );
  }

  const any = BigInt(data.total) > 0n;
  const tagged = tags.filter((tag) => BigInt(tag[kind]) > 0n);
  // Folded, and nothing picked, for a new period or the other side.
  const key = `${kind}-${period.from}-${period.to}`;
  const dayHref = (from: string, to: string) => recordsHref({}, from, to);
  const byDay = data.bucket === "day" ? "Day by day" : "Month by month";

  return (
    <div className="pt-1.5 lg:grid lg:grid-cols-[7fr_5fr] lg:gap-x-4">
      <div className="lg:col-span-2">
        <PeriodTotals
          data={data}
          kind={kind}
          chosen={chosen}
          periodKind={period.kind}
          running={running}
          onChoose={chooseKind}
        />
        {lastWeek}
      </div>

      {any ? (
        <>
          <Section
            title={kind === "income" ? "Where it came from" : "Where it went"}
          >
            <CategoryList
              key={key}
              slices={data.categories}
              total={data.total}
              recordsHref={(category) => recordsHref({ category })}
            />
          </Section>
          <Section title={byDay} className="pb-3">
            {period.kind === "month" ? (
              <SpendingCalendar
                key={key}
                period={period}
                series={data.series}
                kind={kind}
                today={today}
                weekStart={prefsOf(calendar).weekStart}
                recordsHref={dayHref}
              />
            ) : (
              <PeriodBars
                key={key}
                period={period}
                series={data.series}
                bucket={data.bucket}
                kind={kind}
                today={today}
                recordsHref={dayHref}
              />
            )}
          </Section>
        </>
      ) : null}

      <BalanceLine
        points={data.balances}
        bucket={data.bucket}
        accounts={accounts}
        accountId={accountId}
        today={today}
      />

      {tagged.length > 0 ? (
        <Section title="Tags" wide>
          <TagTotals
            tags={tagged}
            kind={kind}
            recordsHref={(tag) => recordsHref({ tag })}
          />
        </Section>
      ) : null}
    </div>
  );
}

function Section({
  title,
  wide = false,
  className,
  children,
}: {
  title: string;
  /** Both columns of a wide screen. */
  wide?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <section
      aria-label={title}
      className={cn("mt-4 min-w-0", wide && "lg:col-span-2")}
    >
      <SectionHeader large title={title} />
      <div className={cn("panel rounded-card px-4 py-1", className)}>
        {children}
      </div>
    </section>
  );
}
