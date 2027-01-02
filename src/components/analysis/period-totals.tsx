"use client";

import { Card } from "@/components/shared/surface";
import { Amount } from "@/components/shared/amount";
import { RollingAmount } from "@/components/shared/rolling-amount";
import { TotalChip } from "@/components/shared/total-chip";
import { changeSince, describeInsight } from "@/lib/insight";
import type { PeriodKind } from "@/lib/period";
import type { AnalysisData } from "@/lib/queries/analysis";
import { cn } from "@/lib/utils";

const SIDES = [
  { kind: "expense", label: "Spent" },
  { kind: "income", label: "Received" },
] as const;

/**
 * The answer before any chart: the two totals, which are also the way to
 * see only one side, what most of it was, how much a day, and against what.
 */
export function PeriodTotals({
  data,
  kind,
  chosen,
  periodKind,
  running,
  onChoose,
}: {
  data: AnalysisData;
  /** The side `data` is about. */
  kind: "income" | "expense";
  /** The side just pressed, before its numbers have arrived. */
  chosen: "income" | "expense";
  periodKind: PeriodKind;
  running: boolean;
  onChoose: (kind: "income" | "expense") => void;
}) {
  const total = BigInt(data.total);
  const previous = BigInt(data.previousTotal);
  // Divided by the days that have happened, not the days on the calendar.
  const over = Math.max(1, data.daysElapsed);
  const change = changeSince(total, previous);
  // For spending, less is good; for income it is the other way round.
  const good = change ? (kind === "expense" ? change < 0 : change > 0) : null;
  const top = data.categories.reduce<AnalysisData["categories"][number] | null>(
    (most, slice) =>
      !most || BigInt(slice.total) > BigInt(most.total) ? slice : most,
    null,
  );

  return (
    <Card className="px-4 py-2">
      <div
        role="group"
        aria-label="Show"
        className="-mx-2 grid grid-cols-2 gap-2"
      >
        {SIDES.map(({ kind: side, label }) => (
          <TotalChip
            key={side}
            amount={BigInt(
              side === "income" ? data.incomeTotal : data.expenseTotal,
            )}
            label={label}
            on={side === chosen}
            rolls
            onPress={() => onChoose(side)}
          />
        ))}
      </div>

      <p className="text-text-secondary py-2 text-sm">
        {describeInsight({
          kind,
          periodKind,
          running,
          top: top ? { name: top.name, total: BigInt(top.total) } : null,
          total,
        })}
      </p>

      {total > 0n ? (
        <dl className="border-hairline grid grid-cols-2 gap-6 border-t pt-3 pb-1">
          <div className="flex min-w-0 flex-col-reverse justify-end">
            <dt className="text-text-secondary text-sm">
              over {over} {over === 1 ? "day" : "days"}
              {running && data.daysElapsed < data.days ? " so far" : ""}
            </dt>
            <dd className="font-semibold">
              {/* Whole: an average is an estimate. */}
              <RollingAmount value={(total / BigInt(over)).toString()} /> a day
            </dd>
          </div>
          <div className="flex min-w-0 flex-col-reverse justify-end">
            <dt className="text-text-secondary text-sm">
              {change === null ? (
                "to compare with"
              ) : (
                // One line: the amount drops out where both do not fit. A
                // window across two years is long enough to need two anyway.
                <span
                  className={cn(
                    "flex flex-wrap",
                    data.previousLabel.length < 20 && "h-5 overflow-hidden",
                  )}
                >
                  <span>
                    {change === 0 ? "as" : "than"} {data.previousLabel}
                  </span>
                  <span className="whitespace-pre">
                    , <Amount value={previous} signDisplay="never" whole />
                  </span>
                </span>
              )}
            </dt>
            <dd
              className={cn(
                "font-semibold",
                good === true && "text-income",
                good === false && "text-expense",
              )}
            >
              {change === null
                ? "Nothing before"
                : change === 0
                  ? "About the same"
                  : `${Math.abs(change)}% ${change > 0 ? "more" : "less"}`}
            </dd>
          </div>
        </dl>
      ) : null}
    </Card>
  );
}
