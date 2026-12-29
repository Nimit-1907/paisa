"use client";

import * as React from "react";

import { Search } from "@/components/icons";
import { Amount } from "@/components/shared/amount";
import { useFormatMoney, useHaptic } from "@/components/profile-provider";
import { type DaySums, type Kind, barHeights } from "@/lib/day-bars";
import { dateFormat } from "@/lib/date-format";
import { dayDifference } from "@/lib/recurrence";
import { cn } from "@/lib/utils";

const DAY = dateFormat({
  timeZone: "UTC",
  weekday: "long",
  day: "numeric",
  month: "long",
});
const PLAIN = dateFormat({ timeZone: "UTC", day: "numeric", month: "long" });

/** "Today, 18 December", or "Friday 4 December". */
function longDay(on: string, today: string): string {
  const date = new Date(`${on}T00:00:00Z`);
  const away = dayDifference(today, on);
  if (away === 0) return `Today, ${PLAIN.format(date)}`;
  if (away === -1) return `Yesterday, ${PLAIN.format(date)}`;
  return DAY.format(date).replace(",", "");
}

const VERB: Record<Kind, string> = {
  expense: "spent",
  income: "received",
  transfer: "moved",
};

/** A finger has to go this far sideways before the bars take it. */
const SIDEWAYS = 6;

/**
 * One bar a day, and the way to any of them.
 *
 * Tap or slide and the list goes to that day; scroll the list and the bars
 * keep up. It stays at the top, so on the 25th the 3rd is one slide away
 * rather than a long scroll. A slider rather than thirty buttons: a bar is
 * eight pixels wide on a phone.
 */
export function DayStrip({
  days,
  sums,
  kind,
  today,
  list,
  onReach,
  onSearch,
}: {
  /** Every day of the month, `yyyy-mm-dd`. */
  days: string[];
  sums: Record<string, DaySums>;
  kind: Kind;
  today: string;
  /** The ledger, whose days carry `data-day`. */
  list: React.RefObject<HTMLDivElement | null>;
  /** Loads the list down to a day, when it does not reach that far yet. */
  onReach: (day: string) => Promise<void>;
  onSearch: () => void;
}) {
  const formatMoney = useFormatMoney();
  const tap = useHaptic();
  const root = React.useRef<HTMLDivElement>(null);
  const bars = React.useRef<HTMLDivElement>(null);

  const lived = Math.max(1, days.filter((day) => day <= today).length);
  const [at, setAt] = React.useState(lived - 1);
  const [stuck, setStuck] = React.useState(false);
  const selected = Math.min(at, lived - 1);
  const on = days[selected]!;

  const grab = React.useRef<{ x: number; on: boolean } | null>(null);
  /** Until when the list is where a jump put it, not where a thumb did. */
  const jumped = React.useRef(0);
  const current = React.useRef(selected);
  current.current = selected;

  /** The day under the bars, or the nearest one before it with anything. */
  const sectionFor = React.useCallback(
    (day: string) =>
      [
        ...(list.current?.querySelectorAll<HTMLElement>("[data-day]") ?? []),
      ].find((section) => section.dataset.day! <= day),
    [list],
  );

  const jump = React.useCallback(
    (next: number) => {
      const index = Math.max(0, Math.min(lived - 1, next));
      if (index === current.current && grab.current?.on) return;
      if (grab.current?.on) tap(8);
      setAt(index);
      current.current = index;

      const go = (oldest?: HTMLElement) => {
        const section = sectionFor(days[index]!) ?? oldest;
        if (!section || !root.current) return;
        jumped.current = Date.now() + 400;
        const height = root.current.offsetHeight;
        window.scrollTo({
          top: section.getBoundingClientRect().top + window.scrollY - height,
          behavior: "instant",
        });
      };
      go();
      if (!sectionFor(days[index]!)) {
        // Still the day wanted by the time it has loaded?
        void onReach(days[index]!).then(() => {
          if (current.current !== index) return;
          requestAnimationFrame(() =>
            // Before the first record of the month: that one is the nearest.
            go(
              [
                ...(list.current?.querySelectorAll<HTMLElement>("[data-day]") ??
                  []),
              ].at(-1),
            ),
          );
        });
      }
    },
    [days, list, lived, onReach, sectionFor, tap],
  );

  React.useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const box = root.current?.getBoundingClientRect();
      if (!box) return;
      const top = Number.parseFloat(getComputedStyle(root.current!).top) || 0;
      // Not mid-slide: the bars would shrink under the finger.
      if (!grab.current) setStuck(window.scrollY > 0 && box.top <= top + 1);
      if (grab.current || Date.now() < jumped.current) return;

      const under = box.bottom + 8;
      const section = [
        ...(list.current?.querySelectorAll<HTMLElement>("[data-day]") ?? []),
      ].find((each) => each.getBoundingClientRect().bottom > under);
      const index = section ? days.indexOf(section.dataset.day!) : -1;
      // At the very top the day is today, whatever was last recorded.
      if (window.scrollY <= 0) setAt(lived - 1);
      else if (index >= 0) setAt(index);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(read);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(frame);
    };
  }, [days, list, lived]);

  // The dates down the ledger stop under the strip, however tall it is.
  React.useLayoutEffect(() => {
    const node = root.current;
    if (!node) return;
    const ledger = list.current;
    const measure = () =>
      ledger?.style.setProperty("--strip", `${node.offsetHeight}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => {
      observer.disconnect();
      ledger?.style.removeProperty("--strip");
    };
  }, [list]);

  function dayAt(clientX: number) {
    const box = bars.current!.getBoundingClientRect();
    return Math.floor(((clientX - box.left) / box.width) * days.length);
  }

  function letGo() {
    grab.current = null;
    const box = root.current?.getBoundingClientRect();
    if (box) {
      const top = Number.parseFloat(getComputedStyle(root.current!).top) || 0;
      setStuck(window.scrollY > 0 && box.top <= top + 1);
    }
  }

  const amounts = days.map((day) => BigInt(sums[day]?.[kind] ?? "0"));
  const heights = barHeights(amounts.map(Number));
  const amount = amounts[selected]!;
  const name = longDay(on, today);
  const none = sums[on] ? `Nothing ${VERB[kind]}` : "Nothing recorded";

  return (
    <div
      ref={root}
      className={cn(
        "panel sticky top-[env(safe-area-inset-top)] z-20 flex items-center gap-3 border-b px-4 pt-2",
        // Stuck, it runs edge to edge, and behind a phone's status bar.
        stuck
          ? "border-hairline before:bg-panel -mx-4 before:absolute before:inset-x-0 before:bottom-full before:h-[env(safe-area-inset-top)] lg:mx-0"
          : "rounded-t-card border-transparent",
      )}
    >
      <div
        role="slider"
        tabIndex={0}
        aria-label="Go to a day"
        aria-valuemin={1}
        aria-valuemax={lived}
        aria-valuenow={selected + 1}
        aria-valuetext={`${name}: ${amount > 0n ? `${formatMoney(amount)} ${VERB[kind]}` : none}`}
        className="min-w-0 flex-1 cursor-pointer touch-pan-y rounded-[6px] select-none"
        onKeyDown={(event) => {
          const next = {
            ArrowLeft: selected - 1,
            ArrowRight: selected + 1,
            Home: 0,
            End: lived - 1,
          }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          jump(next);
        }}
        onPointerDownCapture={(event) => {
          // A slide that drifts down is not a pull to refresh.
          event.stopPropagation();
          // A finger takes the bars by a tap or a sideways slide only, so
          // scrolling past them moves nothing.
          grab.current = {
            x: event.clientX,
            on: event.pointerType === "mouse",
          };
          event.currentTarget.setPointerCapture(event.pointerId);
          if (grab.current.on) jump(dayAt(event.clientX));
        }}
        onPointerMove={(event) => {
          if (!grab.current) return;
          if (Math.abs(event.clientX - grab.current.x) > SIDEWAYS) {
            grab.current.on = true;
          }
          if (grab.current.on) jump(dayAt(event.clientX));
        }}
        onPointerUp={(event) => {
          if (grab.current && !grab.current.on) jump(dayAt(event.clientX));
          letGo();
        }}
        onPointerCancel={letGo}
      >
        <div
          ref={bars}
          aria-hidden="true"
          className="mt-1.5 flex h-[42px] items-end gap-[3px] lg:h-14"
        >
          {days.map((day, index) => (
            <span
              key={day}
              className={cn(
                "relative min-h-[3px] flex-1 rounded-[3px] transition-[height,background-color] duration-200 motion-reduce:transition-none",
                index === selected ? "bg-accent" : "bg-day-bar",
                day > today && "opacity-45",
              )}
              style={{ height: `${heights[index]!.height}%` }}
            >
              {heights[index]!.cut ? (
                <span className="bg-background absolute -inset-x-0.5 top-[7px] h-[3px] -rotate-[18deg]" />
              ) : null}
            </span>
          ))}
        </div>
        <div className="flex min-h-9 items-center justify-between gap-3 pt-1.5 pb-1.5 text-sm">
          <span className="truncate font-semibold">{name}</span>
          <span className="text-text-secondary shrink-0">
            {amount > 0n ? (
              <>
                <Amount value={amount} signDisplay="never" whole /> {VERB[kind]}
              </>
            ) : (
              none
            )}
          </span>
        </div>
      </div>

      {stuck ? (
        <button
          type="button"
          onClick={onSearch}
          aria-label="Search or add"
          className="bg-surface rounded-control pressable flex size-12 shrink-0 items-center justify-center"
        >
          <Search className="size-[22px]" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
