"use client";

import * as React from "react";

import { Card } from "@/components/shared/surface";
import {
  ChevronLeft,
  ChevronRight,
  Plus,
  TriangleAlert,
} from "@/components/icons";
import { useHaptic } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { type BarGrab, useBarSlide } from "@/components/shared/bar-strip";
import { HeadingButton } from "@/components/shared/heading-button";
import { SectionHeader } from "@/components/shared/section-header";
import { Tile } from "@/components/shared/tile";
import { Button } from "@/components/ui/button";
import { dateOf, type MonthDays, spentByDay } from "@/lib/budget-days";
import { shortDay } from "@/lib/cycle";
import { usePrefersReducedMotion } from "@/lib/motion";
import type { BudgetLine } from "@/lib/queries/budgets";
import { budgetPercent } from "@/lib/schemas/budgets";
import { cn } from "@/lib/utils";

/** How long a tap takes to bring the day line over. */
const GLIDE = 320;

/**
 * Every category budget, worst first, under one day line.
 *
 * The line starts on today. Slid on, every bar grows to where this pace and
 * the bills still to come take it by that day, and the heading says how many
 * would be over. A month that is not running has no line.
 */
export function BudgetList({
  lines,
  days,
  onAdd,
  onOpen,
}: {
  lines: BudgetLine[];
  days: MonthDays | null;
  /** Null when every category has a budget already. */
  onAdd: (() => void) | null;
  onOpen: (line: BudgetLine) => void;
}) {
  const [picked, setPicked] = React.useState<number | null>(null);
  const [held, setHeld] = React.useState(false);
  const day = days ? (picked ?? days.today) : 0;
  const moved = days !== null && day !== days.today;
  const ahead = days !== null && day > days.today;

  const rows = lines.map((line) => ({
    line,
    spent: days
      ? spentByDay(days, line.categoryId, BigInt(line.spent), day)
      : BigInt(line.spent),
  }));
  const over = rows.filter(
    ({ line, spent }) => spent > BigInt(line.budget),
  ).length;

  // Shared by the rail and Back to today, so the last one asked for wins.
  const frame = React.useRef(0);
  const calm = usePrefersReducedMotion();
  React.useEffect(() => () => cancelAnimationFrame(frame.current), []);
  function glide(to: number) {
    cancelAnimationFrame(frame.current);
    if (calm) return setPicked(to);
    const start = performance.now();
    frame.current = requestAnimationFrame(function step(now) {
      const part = Math.min(1, Math.max(0, (now - start) / GLIDE));
      setPicked(Math.round(day + (to - day) * (1 - (1 - part) ** 3)));
      if (part < 1) frame.current = requestAnimationFrame(step);
    });
  }

  return (
    <section aria-label="By category">
      <SectionHeader
        title={
          moved ? (
            <span>
              <span className={over > 0 ? "text-expense" : undefined}>
                {over > 0 ? `${over} over` : "None over"}
              </span>{" "}
              by {shortDay(dateOf(days, day))}
            </span>
          ) : (
            "By category"
          )
        }
        count={moved ? undefined : lines.length}
        trailing={
          moved ? (
            <Button
              variant="ghost"
              size="touch"
              className="text-accent px-3"
              onClick={() => glide(days.today)}
            >
              Back to today
            </Button>
          ) : onAdd ? (
            <HeadingButton icon={Plus} onClick={onAdd}>
              Add
            </HeadingButton>
          ) : null
        }
      />

      <Card className="relative isolate px-4 pb-1">
        {days ? (
          <DayRail
            days={days}
            day={day}
            over={over}
            held={held}
            onHeld={setHeld}
            onSlide={(to) => {
              cancelAnimationFrame(frame.current);
              setPicked(to);
            }}
            onTap={glide}
          />
        ) : null}
        <ul>
          {rows.map(({ line, spent }) => (
            <li key={line.categoryId}>
              <BudgetRow
                line={line}
                spent={spent}
                days={days}
                day={day}
                held={held}
                onOpen={() => onOpen(line)}
              />
            </li>
          ))}
        </ul>
        {days ? (
          <p className="text-text-secondary border-hairline flex min-h-11 items-center border-t text-sm">
            {ahead
              ? "At this pace, with the bills still to come"
              : moved
                ? "What was spent by this day"
                : days.last > days.today
                  ? "Slide the day to look ahead"
                  : days.last < days.count
                    ? "Too early in the month to look ahead"
                    : "Slide the day to look back"}
          </p>
        ) : null}
      </Card>
    </section>
  );
}

/** The day itself, on a rail over the bars, and the line it drops. */
function DayRail({
  days,
  day,
  over,
  held,
  onHeld,
  onSlide,
  onTap,
}: {
  days: MonthDays;
  day: number;
  over: number;
  held: boolean;
  onHeld: (held: boolean) => void;
  onSlide: (day: number) => void;
  onTap: (day: number) => void;
}) {
  const tap = useHaptic();
  const rail = React.useRef<HTMLDivElement>(null);
  const grab = React.useRef<BarGrab>(null);
  const x = (day * 100) / days.count;
  const name = day === days.today ? "Today" : shortDay(dateOf(days, day));
  const clamp = (to: number) => Math.max(1, Math.min(days.last, to));

  const slide = useBarSlide({
    grab,
    bars: rail,
    count: days.count,
    onAt(index) {
      const to = clamp(index + 1);
      if (!grab.current?.on) return onTap(to);
      onHeld(true);
      if (to === day) return;
      tap(5);
      onSlide(to);
    },
    onEnd: () => onHeld(false),
  });

  return (
    <>
      <div
        ref={rail}
        role="slider"
        tabIndex={0}
        aria-label="Day of the month"
        aria-valuemin={1}
        aria-valuemax={days.last}
        aria-valuenow={day}
        aria-valuetext={`${name}, ${over > 0 ? over : "none"} over budget`}
        className="rounded-control relative ml-13 h-13 cursor-grab touch-pan-y select-none"
        onKeyDown={(event) => {
          const to = {
            ArrowLeft: day - 1,
            ArrowRight: day + 1,
            Home: 1,
            End: days.last,
          }[event.key];
          if (to === undefined) return;
          event.preventDefault();
          onSlide(clamp(to));
        }}
        {...slide}
      >
        <span
          aria-hidden="true"
          className="bg-surface-muted absolute inset-x-0 top-[25px] h-0.5 rounded-full"
        >
          <span
            className="bg-day-bar block h-full rounded-full"
            style={{ width: `${x}%` }}
          />
        </span>
        <span
          aria-hidden="true"
          className={cn(
            "rounded-segment absolute top-[11px] z-[2] flex h-[30px] items-center gap-1 px-2 text-sm font-semibold whitespace-nowrap transition-colors",
            held ? "bg-accent text-on-accent" : "bg-accent-soft text-accent",
          )}
          // Centred on its line, and kept inside the card at either end.
          style={{
            left: `${x}%`,
            transform: `translateX(-${x > 84 ? 50 + ((x - 84) / 16) * 50 : x < 14 ? (x / 14) * 50 : 50}%)`,
          }}
        >
          <ChevronLeft className="size-3.5" />
          {name}
          <ChevronRight className="size-3.5" />
        </span>
      </div>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute top-[42px] right-4 bottom-[52px] left-[68px]"
      >
        <span
          className="border-accent absolute inset-y-0 -ml-px border-l-2 border-dotted opacity-55"
          style={{ left: `${x}%` }}
        />
      </span>
    </>
  );
}

function BudgetRow({
  line,
  spent,
  days,
  day,
  held,
  onOpen,
}: {
  line: BudgetLine;
  /** By the day the line is on. */
  spent: bigint;
  days: MonthDays | null;
  day: number;
  held: boolean;
  onOpen: () => void;
}) {
  const budget = BigInt(line.budget);
  const carry = BigInt(line.carry);
  const soFar = BigInt(line.spent);
  const over = spent > budget;
  // A budget rolled down to nothing by last month's overspend: anything
  // spent is over it. The shared helper reads a zero as "no budget".
  const share = (amount: bigint) =>
    budget === 0n && amount > 0n ? 100 : budgetPercent(amount, budget);
  const percent = share(spent);
  const ahead = days !== null && day > days.today;
  // Rent paid on the 1st is most of its budget and no worry: what counts is
  // whether this pace runs past the limit before the month does.
  const quick =
    days !== null &&
    day === days.today &&
    !over &&
    days.last === days.count &&
    spentByDay(days, line.categoryId, soFar, days.count) > budget;
  const near =
    !over &&
    percent >= 90 &&
    days !== null &&
    percent > (day * 100) / days.count + 4;
  const bar = over ? "bg-expense" : near ? "bg-bar-warning" : "bg-accent";
  const grow = held
    ? ""
    : "transition-[width] duration-300 ease-out motion-reduce:transition-none";

  return (
    <button
      type="button"
      onClick={onOpen}
      className="rounded-control flex min-h-[76px] w-full items-center gap-3 py-2 text-left"
    >
      <Tile tinted tint={line.tint} icon={line.icon} />
      <span className="min-w-0 flex-1">
        {/* The words stand on the card, so the day line runs behind them.
            A name is never cut for its figures: they take the next line. */}
        <span className="flex flex-wrap items-baseline justify-between">
          <span className="bg-background relative z-[1] max-w-full truncate pr-1 font-semibold">
            {line.name}
          </span>
          <span className="bg-background relative z-[1] amount-lead ml-auto shrink-0 pl-1">
            <span className="font-semibold">
              <Amount value={spent} signDisplay="never" whole />
            </span>
            <span className="text-text-secondary text-sm">
              {" of "}
              <Amount value={budget} signDisplay="never" whole />
            </span>
          </span>
        </span>

        <span
          role="progressbar"
          aria-label={`${line.name}: ${Math.round(percent)}% of the budget spent${
            quick ? ", ahead of the month" : ""
          }`}
          aria-valuenow={Math.round(percent)}
          aria-valuemin={0}
          aria-valuemax={100}
          className="bg-surface-muted relative mt-2 mb-1 block h-1.5 overflow-hidden rounded-full"
        >
          {ahead ? (
            <span
              className={cn(
                "absolute inset-y-0 left-0 rounded-full opacity-40",
                bar,
                grow,
              )}
              style={{ width: `${Math.min(100, percent)}%` }}
            />
          ) : null}
          <span
            className={cn("absolute inset-y-0 left-0 rounded-full", bar, grow)}
            style={{
              width: `${Math.min(100, ahead ? share(soFar) : percent)}%`,
            }}
          />
        </span>

        <span className="amount-lead text-text-secondary flex items-baseline justify-between gap-2 text-sm">
          <span className="bg-background relative z-[1] pr-2">
            {over ? (
              <span className="text-expense font-semibold">
                <TriangleAlert
                  className="mr-1 inline size-[15px] align-[-2.5px]"
                  aria-hidden="true"
                />
                {ahead ? "Would be over by " : "Over by "}
                <Amount value={spent - budget} signDisplay="never" whole />
              </span>
            ) : (
              <>
                <Amount value={budget - spent} signDisplay="never" whole /> left
              </>
            )}
          </span>
          {quick ? (
            <span className="bg-background text-warning relative z-[1] shrink-0 pl-2 font-semibold">
              Ahead of the month
            </span>
          ) : null}
        </span>

        {carry !== 0n ? (
          <span className="bg-background text-text-secondary relative z-[1] inline-block pr-2 text-sm">
            {carry > 0n ? "Includes " : "Less "}
            <Amount
              value={carry > 0n ? carry : -carry}
              signDisplay="never"
              whole
            />
            {carry > 0n ? " rolled over" : " carried over from overspending"}
          </span>
        ) : null}
      </span>
    </button>
  );
}
