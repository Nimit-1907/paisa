"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { ChartPie } from "@/components/icons";

import {
  type BalanceAccount,
  BalanceLine,
} from "@/components/analysis/balance-line";
import { CategoryBars } from "@/components/analysis/category-bars";
import { PeriodBars } from "@/components/analysis/period-bars";
import { PeriodSelector } from "@/components/analysis/period-selector";
import { SummaryCards } from "@/components/analysis/summary-cards";
import { Amount } from "@/components/shared/amount";
import { EmptyState } from "@/components/shared/empty-state";
import { HeroStat } from "@/components/shared/hero-stat";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { AddRecordButton } from "@/components/records/add-record-button";
import { cn } from "@/lib/utils";
import { describeInsight } from "@/lib/insight";
import {
  type CalendarPrefs,
  type Period,
  periodLabel,
  prefsOf,
} from "@/lib/period";
import type {
  AnalysisData,
  TagTotal,
  WeeklyRecap,
} from "@/lib/queries/analysis";
import { WeeklyRecapCard } from "@/components/analysis/weekly-recap";
import { TagTotals } from "@/components/analysis/tag-totals";
import { SpendingCalendar } from "@/components/analysis/spending-calendar";

/**
 * The Analysis tab.
 *
 * Everything on it is a view of one period and one side of the ledger, both
 * of which live in the URL. The numbers come from the same rows Records
 * lists, grouped in the database rather than re-added here.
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

  function chooseKind(next: "income" | "expense") {
    const search = new URLSearchParams(params.toString());
    search.set("t", next);
    router.replace(`${pathname}?${search.toString()}`, { scroll: false });
  }

  /**
   * Records, filtered to one category over the same dates.
   *
   * `m` puts Records on the month the period starts in and `from`/`to` carry
   * the exact window, so a week in the middle of a month lands on precisely
   * the records the slice was drawn from.
   */
  function recordsHref(categoryId: string) {
    const search = new URLSearchParams({
      m: period.from.slice(0, 7),
      category: categoryId,
      type: kind,
      from: period.from,
      to: period.to,
    });

    return `/records?${search.toString()}`;
  }

  /** Records carrying one tag, over the same dates. */
  function tagRecordsHref(tag: string) {
    const search = new URLSearchParams({
      m: period.from.slice(0, 7),
      tag,
      type: kind,
      from: period.from,
      to: period.to,
    });

    return `/records?${search.toString()}`;
  }

  // The headline: what changed, in words, before any chart asks to be read.
  const insight = describeInsight({
    kind,
    periodKind: period.kind,
    top: data.categories[0]
      ? {
          name: data.categories[0].name,
          total: BigInt(data.categories[0].total),
        }
      : null,
    topPrevious: data.topPrevious === null ? null : BigInt(data.topPrevious),
    total: BigInt(data.total),
    partial: data.previousPartial,
  });

  const nothing =
    data.categories.length === 0 &&
    BigInt(data.incomeTotal) === 0n &&
    BigInt(data.expenseTotal) === 0n;

  return (
    <div className="space-y-4">
      {recap ? <WeeklyRecapCard recap={recap} /> : null}

      <div className="space-y-4 lg:flex lg:items-center lg:gap-4 lg:space-y-0">
        <PeriodSelector period={period} today={today} calendar={calendar} />

        {/* The shared control, not a tinted one of its own. A segment that
          changes colour with its own value competes with the figures it is
          filtering, which are the things the colour is actually about. */}
        <SegmentedControl
          className="max-w-md lg:w-64 lg:shrink-0"
          label="Income or expense"
          value={kind}
          onChange={chooseKind}
          options={[
            { value: "expense", label: "Expense" },
            { value: "income", label: "Income" },
          ]}
        />
      </div>

      {nothing ? (
        <EmptyState
          icon={ChartPie}
          title="Nothing in this period"
          description="The charts fill in from the same rows Records lists, so they need a record or two first."
          action={<AddRecordButton />}
        />
      ) : (
        <>
          {/*
            A bento grid: two columns on a phone, twelve from `lg`.

            The two tiles run under the headline. Then where and when sit
            side by side, and the balance takes the full width, since a line
            read left to right wants length.

            On a phone it is a stack, in the order the questions come: the
            sentence, then how much a day, then where, then when.
          */}
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2 grid grid-cols-2 gap-3 lg:grid-cols-12">
              {/*
                The one bold card on the screen, and the only figure on it
                that is the period's own total.

                Phase 13 printed the sentence in a flat strip and left the
                total to be read off the middle of the donut, which is the
                one place on the screen already carrying a shape. The
                sentence is the headline; the number it is about belongs
                above it, not inside a ring.
              */}
              <HeroStat
                className="col-span-2 lg:col-span-12"
                label={kind === "income" ? "Earned" : "Spent"}
                value={
                  <span
                    className={kind === "income" ? "text-income" : undefined}
                  >
                    <Amount
                      value={BigInt(data.total)}
                      signDisplay="never"
                      whole
                    />
                  </span>
                }
                helper={insight ?? periodLabel(period)}
              />

              <SummaryCards data={data} kind={kind} />

              {data.categories.length > 0 ? (
                <CategoryBars
                  // Folded again for a new period or the other side.
                  key={`${kind}-${period.from}-${period.to}`}
                  slices={data.categories}
                  total={data.total}
                  kind={kind}
                  recordsHref={recordsHref}
                  className="col-span-2 self-start lg:col-span-7"
                />
              ) : null}

              {/*
                The days once, not twice. A month is a calendar, each day a
                link to its records; a week, a year or a range has no month
                to lay out, so it is bars.
              */}
              {period.kind === "month" ? (
                <SpendingCalendar
                  period={period}
                  series={data.series}
                  kind={kind}
                  today={today}
                  weekStart={prefsOf(calendar).weekStart}
                  className={cn(
                    "col-span-2 self-start",
                    data.categories.length > 0
                      ? "lg:col-span-5"
                      : "lg:col-span-12",
                  )}
                />
              ) : (
                <PeriodBars
                  period={period}
                  series={data.series}
                  bucket={data.bucket}
                  incomeTotal={data.incomeTotal}
                  expenseTotal={data.expenseTotal}
                  kind={kind}
                  className={cn(
                    "col-span-2 self-start",
                    data.categories.length > 0
                      ? "lg:col-span-5"
                      : "lg:col-span-12",
                  )}
                />
              )}

              <BalanceLine
                points={data.balances}
                bucket={data.bucket}
                accounts={accounts}
                accountId={accountId}
                className="col-span-2 lg:col-span-12"
              />

              <TagTotals
                tags={tags}
                kind={kind}
                recordsHref={tagRecordsHref}
                className="col-span-2 lg:col-span-12"
              />
            </div>
          </div>
        </>
      )}
    </div>
  );
}
