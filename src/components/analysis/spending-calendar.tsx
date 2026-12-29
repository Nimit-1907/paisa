"use client";

import * as React from "react";

import { DayLine } from "@/components/analysis/day-line";
import { useCurrency } from "@/components/profile-provider";
import { daysBetween } from "@/lib/day-bars";
import { formatWith } from "@/lib/money";
import { bucketTitle, type Period } from "@/lib/period";
import type { SeriesPoint } from "@/lib/queries/analysis";
import { weekdayOf } from "@/lib/recurrence";
import { cn } from "@/lib/utils";

/**
 * Violet for spending, which is the ordinary case and not a warning; green
 * for income. Shades from nothing to the busiest ordinary day, all from the token.
 * Capped at half strength: in dark mode both colours are light, and
 * past 50% the day's number on top of them falls under AA.
 */
const LEVELS = {
  expense: ["bg-accent/10", "bg-accent/20", "bg-accent/35", "bg-accent/50"],
  income: ["bg-income/10", "bg-income/20", "bg-income/35", "bg-income/50"],
} as const;

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

/**
 * The month as a calendar: each day shaded by what went out (or came in).
 * A tap names the day above it, which opens that day's records.
 *
 * Scaled to the busiest ordinary day, not the busiest day: one rent
 * payment would otherwise leave every other day looking empty.
 */
export function SpendingCalendar({
  period,
  series,
  kind,
  today,
  weekStart,
  recordsHref,
}: {
  period: Period;
  series: SeriesPoint[];
  kind: "income" | "expense";
  /** `yyyy-mm-dd` where the user is: later days have not happened. */
  today: string;
  /** 0 Sunday to 6 Saturday. */
  weekStart: number;
  recordsHref: (from: string, to: string) => string;
}) {
  const currency = useCurrency();
  // Kept with its side. A day of another month is simply not on this one.
  const [choice, setChoice] = React.useState({ kind, day: "" });
  const picked =
    choice.kind === kind && choice.day >= period.from && choice.day <= period.to
      ? choice.day
      : null;
  const byDay = new Map(series.map((point) => [point.on, BigInt(point[kind])]));
  const amountOn = (day: string) => byDay.get(day) ?? 0n;
  const days = daysBetween(period.from, period.to);

  // Nearest-rank 90th percentile of the days with anything. With ten or
  // fewer that is the largest, so darker always means more; past that, the
  // odd rent day stops setting the scale for the rest.
  const amounts = days
    .map(amountOn)
    .filter((amount) => amount > 0n)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const ceiling =
    amounts.length > 0 ? amounts[Math.ceil(amounts.length * 0.9) - 1]! : 0n;

  function level(amount: bigint): number {
    if (amount <= 0n || ceiling <= 0n) return -1;
    const share = Number((amount * 100n) / ceiling);
    return share >= 75 ? 3 : share >= 50 ? 2 : share >= 25 ? 1 : 0;
  }

  const lead = (weekdayOf(period.from) - weekStart + 7) % 7;
  const verb = kind === "income" ? "received" : "spent";
  const name = (day: string) => bucketTitle(day, "day");

  const biggest = days.reduce((top, day) =>
    amountOn(day) > amountOn(top) ? day : top,
  );
  const shown = picked ?? biggest;

  return (
    <>
      <DayLine
        name={picked ? name(picked) : `Biggest day, ${name(biggest)}`}
        amount={amountOn(shown)}
        kind={kind}
        href={recordsHref(shown, shown)}
      />
      {/* A group of buttons rather than an ARIA grid: each day's name says
          its weekday, so the letters above are for the eye only. */}
      <div
        role="group"
        aria-label="Day by day"
        className="-mx-2 grid grid-cols-7 justify-items-center"
      >
        {Array.from({ length: 7 }, (_, index) => (
          <span
            key={`head-${index}`}
            aria-hidden="true"
            className="text-text-secondary text-xs leading-6"
          >
            {WEEKDAYS[(weekStart + index) % 7]}
          </span>
        ))}
        {Array.from({ length: lead }, (_, index) => (
          <span key={`lead-${index}`} aria-hidden="true" />
        ))}
        {days.map((day, index) => {
          const amount = amountOn(day);
          const shade = level(amount);
          // Ahead of today and empty: not yet. A record dated ahead still
          // counts, and is picked like any other day.
          const future = day > today && amount === 0n;
          return (
            <button
              // By place, so the shades fade from one month to the next.
              key={index}
              type="button"
              disabled={future}
              aria-pressed={day === picked}
              aria-current={day === today ? "date" : undefined}
              aria-label={`${name(day)}: ${
                future
                  ? "not yet"
                  : amount > 0n
                    ? `${formatWith(currency, amount, { paise: "trim" })} ${verb}`
                    : `nothing ${verb}`
              }`}
              onClick={() =>
                setChoice({ kind, day: day === picked ? "" : day })
              }
              className="rounded-control flex h-11 w-full items-center justify-center text-sm font-semibold tabular-nums"
            >
              <span
                className={cn(
                  "flex size-10 items-center justify-center rounded-full transition-colors duration-500 motion-reduce:transition-none",
                  // Not faded with opacity, which took its number under AA.
                  future && "text-text-secondary font-medium",
                  shade >= 0 && LEVELS[kind][shade],
                  day === picked &&
                    "ring-accent ring-offset-panel ring-2 ring-offset-2",
                )}
              >
                {Number(day.slice(8, 10))}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
