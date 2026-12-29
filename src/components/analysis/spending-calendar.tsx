"use client";

import Link from "next/link";

import { ChartCard } from "@/components/analysis/chart-shell";
import { useCurrency } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { dateFormat } from "@/lib/date-format";
import { formatWith } from "@/lib/money";
import type { Period } from "@/lib/period";
import type { SeriesPoint } from "@/lib/queries/analysis";
import { addDays, dayDifference, weekdayOf } from "@/lib/recurrence";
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

const dayLabel = dateFormat({
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});

/**
 * The month as a calendar: each day shaded by what went out (or came in),
 * each a link to that day's records.
 *
 * Scaled to the busiest ordinary day, not the busiest day: one rent
 * payment would otherwise leave every other day looking empty. The day
 * above that line takes the darkest shade, which is also the honest way to
 * draw it. Only for a month: a year has no days to shade, and a week is
 * one row the bars already show.
 */
export function SpendingCalendar({
  period,
  series,
  kind,
  today,
  weekStart,
  className,
}: {
  period: Period;
  series: SeriesPoint[];
  kind: "income" | "expense";
  /** `yyyy-mm-dd` where the user is: later days have not happened. */
  today: string;
  /** 0 Sunday to 6 Saturday. */
  weekStart: number;
  className?: string;
}) {
  const currency = useCurrency();
  const byDay = new Map(
    series.map((point) => [
      point.on,
      BigInt(kind === "income" ? point.income : point.expense),
    ]),
  );

  const days: string[] = [];
  for (let day = period.from; day <= period.to; day = addDays(day, 1)) {
    days.push(day);
  }

  // The busiest ordinary day: the 90th percentile of days with anything.
  const amounts = days
    .map((day) => byDay.get(day) ?? 0n)
    .filter((amount) => amount > 0n)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  // Nearest-rank 90th percentile. With ten days or fewer that is the
  // largest, so darker always means more; past that, the odd rent day
  // stops setting the scale for the rest.
  const ceiling =
    amounts.length > 0 ? amounts[Math.ceil(amounts.length * 0.9) - 1] : 0n;

  function level(amount: bigint): number {
    if (amount <= 0n || ceiling <= 0n) return -1;
    const share = Number((amount * 100n) / ceiling);
    return share >= 75 ? 3 : share >= 50 ? 2 : share >= 25 ? 1 : 0;
  }

  const lead = (weekdayOf(period.from) - weekStart + 7) % 7;
  const columns = Array.from(
    { length: 7 },
    (_, index) => (weekStart + index) % 7,
  );
  const verb = kind === "income" ? "came in" : "spent";

  // The calendar cannot say how much, so the biggest day is named under it.
  const biggest = days.reduce<{ day: string; amount: bigint } | null>(
    (top, day) => {
      const amount = byDay.get(day) ?? 0n;
      return amount > (top?.amount ?? 0n) ? { day, amount } : top;
    },
    null,
  );

  return (
    <ChartCard
      title="Day by day"
      subtitle={`Darker is more ${kind === "income" ? "income" : "spending"}. Tap a day for its records.`}
      className={cn("p-2 sm:p-4", className)}
    >
      {/* A group of links rather than an ARIA grid: each day's name says
          its weekday, so the letters above are for the eye only. */}
      <div role="group" aria-label="Day by day" className="grid grid-cols-7">
        {columns.map((weekday, index) => (
          <span
            key={`head-${index}`}
            aria-hidden="true"
            className="text-text-secondary pb-1 text-center text-xs font-semibold"
          >
            {WEEKDAYS[weekday]}
          </span>
        ))}
        {Array.from({ length: lead }, (_, index) => (
          <span key={`lead-${index}`} aria-hidden="true" />
        ))}
        {days.map((day) => {
          const amount = byDay.get(day) ?? 0n;
          const shade = level(amount);
          // Ahead of today and empty: not yet. A record dated ahead still
          // counts, and opens like any other day.
          const future = dayDifference(today, day) > 0 && amount === 0n;
          const label = `${dayLabel.format(new Date(`${day}T00:00:00Z`))}: ${
            future
              ? "not yet"
              : amount > 0n
                ? `${formatWith(currency, amount, { paise: "trim" })} ${verb}`
                : `nothing ${verb}`
          }`;
          const square = (
            <span
              className={cn(
                "rounded-segment flex size-full items-center justify-center text-xs font-semibold tabular-nums",
                // A day to come: no fill, the quieter text colour. Not
                // faded with opacity, which took its number under AA.
                future
                  ? "text-text-secondary"
                  : shade >= 0
                    ? LEVELS[kind][shade]
                    : "bg-surface-muted",
                day === today && "ring-accent ring-2",
              )}
            >
              {Number(day.slice(8, 10))}
            </span>
          );
          return (
            <span key={day} className="size-11">
              {future ? (
                <span
                  role="img"
                  aria-label={label}
                  className="block size-full p-0.5"
                >
                  {square}
                </span>
              ) : (
                <Link
                  href={`/records?${new URLSearchParams({
                    m: day.slice(0, 7),
                    from: day,
                    to: day,
                    type: kind,
                  }).toString()}`}
                  aria-label={label}
                  // The whole 44px cell is the link; the gap between squares
                  // is padding inside it, not outside.
                  className="focus-visible:ring-ring/50 rounded-segment block size-full p-0.5 outline-none focus-visible:ring-[3px]"
                >
                  {square}
                </Link>
              )}
            </span>
          );
        })}
      </div>
      {biggest ? (
        <p className="text-text-secondary mt-3 px-1 text-sm">
          Biggest day: {dayLabel.format(new Date(`${biggest.day}T00:00:00Z`))},{" "}
          <span className="text-text font-semibold">
            <Amount value={biggest.amount} signDisplay="never" whole />
          </span>
        </p>
      ) : null}
    </ChartCard>
  );
}
