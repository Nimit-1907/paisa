"use client";

import * as React from "react";

import { loadYearSpending } from "@/actions/transactions";
import { ChevronLeft, ChevronRight } from "@/components/icons";
import { Amount } from "@/components/shared/amount";
import {
  ResponsiveSheet,
  SheetBody,
} from "@/components/shared/responsive-sheet";
import { Button } from "@/components/ui/button";
import { closeThen } from "@/hooks/use-back-layer";
import type { MonthBounds } from "@/hooks/use-month-nav";
import { dateFormat } from "@/lib/date-format";
import { cn } from "@/lib/utils";

const MONTH = dateFormat({ timeZone: "UTC", month: "long" });
const MONTHS = Array.from({ length: 12 }, (_, index) =>
  MONTH.format(new Date(Date.UTC(2026, index, 1))),
);

/** Any month of any year, each with what was spent in it. */
export function MonthSheet({
  open,
  onOpenChange,
  bounds,
  onPick,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bounds: MonthBounds;
  onPick: (year: number, month: number) => void;
}) {
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Choose a month"
    >
      <SheetBody className="pb-[max(1rem,env(safe-area-inset-bottom))] lg:pb-0">
        <MonthGrid
          bounds={bounds}
          month={bounds.month}
          onPick={(year, month) =>
            closeThen(
              () => onOpenChange(false),
              () => {
                if (year !== bounds.year || month !== bounds.month) {
                  onPick(year, month);
                }
              },
            )
          }
        />
      </SheetBody>
    </ResponsiveSheet>
  );
}

/**
 * The year's twelve months to choose from. Mounted with the sheet it is in,
 * so its figures are asked for again on every opening.
 */
export function MonthGrid({
  bounds,
  month: chosen,
  onPick,
}: {
  bounds: Pick<MonthBounds, "year" | "maxYear" | "maxMonth">;
  /** The month on screen, or null while something else is. */
  month: number | null;
  onPick: (year: number, month: number) => void;
}) {
  const { maxYear, maxMonth } = bounds;
  const [year, setYear] = React.useState(bounds.year);
  const [spent, setSpent] = React.useState<Record<number, string[]>>({});
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let current = true;
    setFailed(false);
    loadYearSpending({ year })
      .then((result) => {
        if (!current) return;
        if (result.ok) setSpent((all) => ({ ...all, [year]: result.data }));
        else setFailed(true);
      })
      // The months can still be chosen without their figures.
      .catch((thrown: unknown) => {
        console.error("[records]", thrown);
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [year]);

  return (
    <>
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="icon-touch"
          aria-label="Previous year"
          onClick={() => setYear(year - 1)}
        >
          <ChevronLeft className="size-5" aria-hidden="true" />
        </Button>
        <span aria-live="polite" className="text-base font-semibold">
          {year}
        </span>
        <Button
          variant="ghost"
          size="icon-touch"
          aria-label="Next year"
          disabled={year >= maxYear}
          onClick={() => setYear(year + 1)}
        >
          <ChevronRight className="size-5" aria-hidden="true" />
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {MONTHS.map((name, index) => {
          const month = index + 1;
          const ahead =
            year > maxYear || (year === maxYear && month > maxMonth);
          const amount = BigInt(spent[year]?.[index] ?? "0");
          const on = year === bounds.year && month === chosen;
          return (
            <button
              key={name}
              type="button"
              disabled={ahead}
              aria-pressed={on}
              onClick={() => onPick(year, month)}
              className={cn(
                "rounded-control pressable min-h-16 px-1 text-base leading-[1.3] font-semibold disabled:opacity-40",
                on ? "chosen" : "bg-surface hoverable:bg-surface-muted",
              )}
            >
              {name}
              <span className="text-text-secondary block min-h-[18px] text-sm font-medium">
                {ahead || (failed && !spent[year]) ? null : !spent[year] ? (
                  <span className="bg-surface-muted rounded-control mx-auto mt-1 block h-3 w-12 animate-pulse motion-reduce:animate-none" />
                ) : amount > 0n ? (
                  <Amount
                    value={amount}
                    signDisplay="never"
                    whole
                    compact={amount >= 10_000_000n}
                  />
                ) : (
                  "Nothing"
                )}
              </span>
            </button>
          );
        })}
      </div>
    </>
  );
}
