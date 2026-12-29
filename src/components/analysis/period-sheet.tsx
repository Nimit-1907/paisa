"use client";

import * as React from "react";

import { loadPeriodList } from "@/actions/analysis";
import { MonthGrid } from "@/components/activity/month-sheet";
import { Amount } from "@/components/shared/amount";
import { DateRangeField } from "@/components/shared/date-picker";
import {
  ResponsiveSheet,
  SheetBody,
  SheetFooter,
} from "@/components/shared/responsive-sheet";
import { SegmentedControl } from "@/components/shared/segmented-control";
import { Button } from "@/components/ui/button";
import { closeThen } from "@/hooks/use-back-layer";
import { cycleBounds, cycleOf } from "@/lib/cycle";
import {
  type CalendarPrefs,
  listedCount,
  MAX_RANGE_DAYS,
  type Period,
  PERIOD_KINDS,
  PERIOD_LABELS,
  type PeriodKind,
  periodContaining,
  periodTitle,
  prefsOf,
  shiftPeriod,
} from "@/lib/period";
import type { PeriodSpending } from "@/lib/queries/analysis";
import { dayDifference } from "@/lib/recurrence";
import { cn } from "@/lib/utils";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  period: Period;
  today: string;
  /** The day of the earliest record, or null while there is none. */
  firstDay: string | null;
  calendar: CalendarPrefs;
  onPick: (period: Period) => void;
};

/** A week, a month, a year or a range, each with what was spent in it. */
export function PeriodSheet({ open, onOpenChange, ...rest }: Props) {
  return (
    <ResponsiveSheet
      open={open}
      onOpenChange={onOpenChange}
      title="Choose a period"
    >
      {/* Mounted with the sheet, so it starts from what is on screen. */}
      <Choices onOpenChange={onOpenChange} {...rest} />
    </ResponsiveSheet>
  );
}

function Choices({
  onOpenChange,
  period,
  today,
  firstDay,
  calendar,
  onPick,
}: Omit<Props, "open">) {
  const [kind, setKind] = React.useState<PeriodKind>(period.kind);
  const [range, setRange] = React.useState({
    from: period.from,
    to: period.to > today ? today : period.to,
  });

  function pick(next: Period) {
    closeThen(
      () => onOpenChange(false),
      () => {
        // The kind too: November and 1 to 30 Nov are drawn differently.
        if (
          next.kind !== period.kind ||
          next.from !== period.from ||
          next.to !== period.to
        ) {
          onPick(next);
        }
      },
    );
  }

  const { startDay } = prefsOf(calendar);
  const now = cycleOf(today, startDay);
  const on = cycleOf(period.from, startDay);

  const { from, to } = range;
  const days = from && to ? dayDifference(from, to) + 1 : 0;
  // Checked here as well as in parsePeriod, so a range is never accepted
  // and then quietly replaced with a different one.
  const problem =
    !from || !to
      ? "Choose both dates"
      : days < 1
        ? "The start is after the end"
        : days - 1 > MAX_RANGE_DAYS
          ? "Five years at most"
          : null;

  return (
    <>
      <SheetBody
        className={cn(
          kind !== "custom" &&
            "pb-[max(1rem,env(safe-area-inset-bottom))] lg:pb-0",
        )}
      >
        <SegmentedControl
          label="Length"
          value={kind}
          onChange={setKind}
          options={PERIOD_KINDS.map((value) => ({
            value,
            label: PERIOD_LABELS[value],
          }))}
        />

        {kind === "month" ? (
          <MonthGrid
            bounds={{ year: on.year, maxYear: now.year, maxMonth: now.month }}
            month={period.kind === "month" ? on.month : null}
            onPick={(year, month) =>
              pick(
                periodContaining(
                  "month",
                  cycleBounds(year, month, startDay).startsOn,
                  calendar,
                ),
              )
            }
          />
        ) : kind === "custom" ? (
          <DateRangeField
            id="insights-range"
            from={from}
            to={to}
            max={today}
            onChange={setRange}
          />
        ) : (
          <PeriodList
            key={kind}
            kind={kind}
            chosen={period}
            today={today}
            firstDay={firstDay}
            calendar={calendar}
            onPick={pick}
          />
        )}
      </SheetBody>

      {kind === "custom" ? (
        <SheetFooter>
          <Button
            size="main"
            className="flex-1"
            disabled={problem !== null}
            onClick={() => pick({ kind: "custom", from, to })}
          >
            {problem ?? `Show ${days} ${days === 1 ? "day" : "days"}`}
          </Button>
        </SheetFooter>
      ) : null}
    </>
  );
}

/** The latest weeks or years, one to a row. */
function PeriodList({
  kind,
  chosen,
  today,
  firstDay,
  calendar,
  onPick,
}: {
  kind: "week" | "year";
  chosen: Period;
  today: string;
  firstDay: string | null;
  calendar: CalendarPrefs;
  onPick: (period: Period) => void;
}) {
  const [rows, setRows] = React.useState<PeriodSpending[] | null>(null);
  const [failed, setFailed] = React.useState(false);

  React.useEffect(() => {
    let current = true;
    loadPeriodList({ kind })
      .then((result) => {
        if (!current) return;
        if (result.ok) setRows(result.data);
        else setFailed(true);
      })
      // The latest ones can still be chosen without their figures.
      .catch((thrown: unknown) => {
        console.error("[analysis]", thrown);
        if (current) setFailed(true);
      });
    return () => {
      current = false;
    };
  }, [kind]);

  // Named while the figures are on their way, so nothing moves under a thumb.
  const latest = periodContaining(kind, today, calendar);
  const listed: (Omit<PeriodSpending, "spent"> & { spent?: string })[] =
    rows ??
    Array.from({ length: listedCount(kind, today, firstDay) }, (_, index) =>
      shiftPeriod(latest, -index, calendar),
    );

  return (
    <ul className="divide-hairline divide-y">
      {listed.map(({ from, to, spent }, index) => {
        const period: Period = { kind, from, to };
        const on = chosen.kind === kind && chosen.from === from;
        const name =
          kind === "week" && index < 2
            ? index === 0
              ? "This week"
              : "Last week"
            : periodTitle(period, today);
        return (
          <li key={from}>
            <button
              type="button"
              aria-pressed={on}
              onClick={() => onPick(period)}
              className="rounded-control flex min-h-[52px] w-full items-center justify-between gap-3 text-left"
            >
              <span className={cn("font-semibold", on && "text-accent")}>
                {name}
              </span>
              <span className="text-text-secondary">
                {spent !== undefined ? (
                  BigInt(spent) > 0n ? (
                    <Amount value={BigInt(spent)} signDisplay="never" whole />
                  ) : (
                    "Nothing"
                  )
                ) : failed ? null : (
                  <span className="bg-surface-muted rounded-control block h-3 w-14 animate-pulse motion-reduce:animate-none" />
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
