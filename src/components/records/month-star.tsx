"use client";

import Link from "next/link";

import { ChevronRight, ThumbsDown } from "@/components/icons";

import { spentLabel } from "@/lib/month-trend";
import { Amount } from "@/components/shared/amount";
import { HeroStat } from "@/components/shared/hero-stat";
import { useCountUp } from "@/lib/motion";
import { cn } from "@/lib/utils";

export type DaySpend = {
  /** `yyyy-mm-dd`. */
  on: string;
  /** Minor units as text, an RSC payload cannot carry a BigInt. */
  expense: string;
};

/**
 * The month card: the number you came for, over the shape of the month.
 *
 * One figure in the display face, and under it a thin bar for every day,
 * taller where more went out. It is the one element in this app that is
 * meant to be recognisable, and it earns the space by being useful: the
 * shape answers "was it one bad week or all of it?" before any chart is
 * opened, and every bar is a link to that day's records.
 *
 * Bars are scaled to the busiest ordinary day rather than the busiest day,
 * so one rent payment does not flatten the other thirty. The outlier runs
 * off the top, which is also the honest way to draw it.
 */
export function MonthStar({
  summary,
  days,
  today,
  trend,
  pastMonth = null,
  regret = "0",
  regretHref,
}: {
  summary: { income: string; expense: string; net: string };
  days: DaySpend[];
  /** Today where the user is, `yyyy-mm-dd`. Empty for a past month. */
  today: string;
  /** "12% less than Oct", when there is a previous month to compare with. */
  trend?: string | null;
  /** "Jul" when the month is over, null while it is running. */
  pastMonth?: string | null;
  /** Minor units marked "not worth it" this month, as text. */
  regret?: string;
  /** Where the regret line goes: the list narrowed to regrets. */
  regretHref?: string;
}) {
  const income = BigInt(summary.income);
  const net = BigInt(summary.net);
  const spent = useCountUp(BigInt(summary.expense));

  const amounts = days.map((day) => Number(BigInt(day.expense)));
  const scale = ordinaryPeak(amounts);

  return (
    <HeroStat
      // Spent, not "left". What is left to spend is the budget's figure, on
      // Home and Budgets; this screen used to print income less spending
      // under nearly the same words, and the two read as a contradiction.
      label={spentLabel(pastMonth)}
      value={<Amount value={spent} signDisplay="never" whole />}
      helper={
        <>
          {income > 0n && net < 0n ? (
            <span className="text-expense font-semibold">
              <Amount value={-net} signDisplay="never" whole /> more than you
              received
            </span>
          ) : (
            <>
              <Amount value={income} signDisplay="never" whole /> received
            </>
          )}
          {trend ? <> · {trend}</> : null}
        </>
      }
    >
      {days.length > 0 ? (
        /*
         * Decoration, deliberately.
         *
         * Each bar was a link to that day's records, which is a lovely idea
         * and an inaccessible one: thirty bars across 328px makes each
         * target about seven pixels wide, against the 24 that WCAG 2.5.8
         * asks for and the 44 this app promises. The behaviour moved to the
         * day headings in the list below, which are full width.
         *
         * Today's bar is the accent on a row of pale ones, better than 3:1
         * apart in both themes, so it is found by its darkness as well as
         * its hue. See src/lib/tokens.test.ts.
         */
        <div aria-hidden="true" className="mt-3 flex h-10 items-end gap-[2px]">
          {days.map((day) => (
            <span
              key={day.on}
              className={cn(
                "flex-1 rounded-[2px]",
                day.on === today ? "bg-accent" : "bg-bar-muted",
              )}
              style={{
                height: `${barHeight(Number(BigInt(day.expense)), scale)}%`,
              }}
            />
          ))}
        </div>
      ) : null}

      {BigInt(regret) > 0n && regretHref ? (
        // Only when something was regretted: a "₹0 regretted" line would be
        // a nag on every month that went fine.
        <Link
          href={regretHref}
          className="text-text-secondary hoverable:text-text -mx-4 mt-2 -mb-3 flex h-11 items-center gap-2 border-t px-4 text-sm"
        >
          <ThumbsDown
            className="text-expense size-4 shrink-0"
            aria-hidden="true"
          />
          <span className="min-w-0 flex-1 truncate">
            <span className="text-text font-semibold">
              <Amount value={BigInt(regret)} signDisplay="never" whole />
            </span>{" "}
            regretted
          </span>
          <ChevronRight className="size-4 shrink-0" aria-hidden="true" />
        </Link>
      ) : null}
    </HeroStat>
  );
}

/**
 * The busiest ordinary day: the 85th percentile of the days with spending.
 *
 * The maximum is the wrong scale for this. One rent payment is five times
 * the next biggest day, and against it a month of real spending draws as
 * twenty-nine identical stubs.
 */
export function ordinaryPeak(values: number[]): number {
  const spending = values.filter((value) => value > 0).sort((a, b) => a - b);
  if (spending.length === 0) return 1;

  const index = Math.min(
    Math.floor(spending.length * 0.85),
    spending.length - 1,
  );

  return spending[index] || 1;
}

/** Percent of the track, floored so an empty day is still a mark. */
export function barHeight(spent: number, scale: number): number {
  return Math.min(100, Math.max(8, (spent / scale) * 100));
}
