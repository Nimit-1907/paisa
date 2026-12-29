"use client";

import { CalendarDays, TrendingDown, TrendingUp } from "@/components/icons";

import { useFormatMoney } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { Card as Surface } from "@/components/shared/surface";
import type { AnalysisData } from "@/lib/queries/analysis";
import { cn } from "@/lib/utils";

/**
 * The two numbers worth reading before any chart: the average per day, and
 * how the period compares with the one before it.
 *
 * The biggest category is already in the sentence above and the first bar
 * below, and the biggest day is on the day-by-day card, so neither has a
 * tile of its own.
 */
export function SummaryCards({
  data,
  kind,
}: {
  data: AnalysisData;
  kind: "income" | "expense";
}) {
  const formatMoney = useFormatMoney();

  const total = BigInt(data.total);
  const previous = BigInt(data.previousTotal);
  // Divided by the days that have happened, not the days on the calendar:
  // on the 14th, November's spending is spread over 14 days.
  const over = Math.max(1, data.daysElapsed);
  const perDay = total / BigInt(over);

  // Percentage in BigInt, then once to a number for display. A previous
  // period of zero has no percentage, everything is an increase from
  // nothing, and "+∞%" is not a useful thing to print.
  // Whole percent, as the Activity card says it.
  const change =
    previous > 0n
      ? Math.round((Number(total - previous) * 100) / Number(previous))
      : null;

  // For spending, less is good; for income it is the other way round.
  // About the same is neither, so it takes no colour.
  const goodDirection =
    change === null || change === 0
      ? null
      : kind === "expense"
        ? change < 0
        : change > 0;

  // A fragment, not a grid of its own: these two are cells in the screen's
  // bento, so the page decides where they sit. Nesting a grid here would
  // make them one cell wearing two hats, and they would not line up with
  // the cards beside them.
  return (
    <>
      <Card
        icon={CalendarDays}
        label="Average per day"
        // Whole rupees: an average is an estimate, and ₹2,196.33 claims a
        // precision it does not have beside figures that are all whole.
        value={<Amount value={perDay} signDisplay="never" whole />}
        hint={`over ${over} ${over === 1 ? "day" : "days"}${
          data.daysElapsed < data.days ? " so far" : ""
        }`}
      />

      <Card
        icon={change !== null && change >= 0 ? TrendingUp : TrendingDown}
        label={`vs ${data.previousLabel}`}
        value={
          change === null
            ? "None"
            : change === 0
              ? "About the same"
              : `${Math.abs(change)}% ${change > 0 ? "more" : "less"}`
        }
        hint={
          previous > 0n
            ? `was ${formatMoney(previous, { signDisplay: "never", paise: "trim" })}`
            : "nothing to compare"
        }
        tone={
          goodDirection === null ? undefined : goodDirection ? "good" : "bad"
        }
      />
    </>
  );
}

function Card({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: {
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  label: string;
  value: React.ReactNode;
  hint: string;
  tone?: "good" | "bad";
}) {
  return (
    // Half the row, on a phone and on a wide screen alike.
    <Surface className="flex flex-col p-3 lg:col-span-6">
      <p className="text-text-secondary flex items-center gap-1.5 text-sm">
        <Icon className="size-3.5" aria-hidden={true} />
        <span className="truncate">{label}</span>
      </p>

      <p
        className={cn(
          "amount mt-1 truncate text-base font-semibold",
          tone === "good" && "text-income",
          tone === "bad" && "text-expense",
        )}
      >
        {value}
      </p>

      <p className="text-text-secondary truncate text-sm">{hint}</p>
    </Surface>
  );
}
