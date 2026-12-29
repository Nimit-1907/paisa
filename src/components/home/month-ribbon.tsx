"use client";

import * as React from "react";

import Link from "next/link";

import { ChevronRight } from "@/components/icons";
import { useFormatMoney } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import { dayName } from "@/lib/day-name";
import { type RibbonDay, ribbonHeights } from "@/lib/month-ribbon";
import { cn } from "@/lib/utils";

/** The bars grow when the month is changed, never on the first page. */
let shownBefore = false;

/**
 * One bar per day, read by tapping, dragging or the arrow keys.
 *
 * It is a slider rather than thirty buttons: a bar is seven pixels wide on
 * a phone, and what somebody does with it is run along the month.
 */
export function MonthRibbon({
  ribbon,
  line,
  today,
}: {
  ribbon: RibbonDay[];
  /** What a day may still cost and stay in budget, minor units, or null. */
  line: string | null;
  today: string;
}) {
  const formatMoney = useFormatMoney();
  const track = React.useRef<HTMLDivElement>(null);
  const lived = Math.max(1, ribbon.filter((day) => !day.ahead).length);
  const [picked, setPicked] = React.useState<number | null>(null);
  const selected = Math.min(picked ?? lived - 1, lived - 1);

  React.useLayoutEffect(() => {
    const first = !shownBefore;
    shownBefore = true;
    if (
      first ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }
    track.current?.querySelectorAll("[data-ribbon-day]").forEach((bar, at) =>
      bar.animate([{ height: "5%" }, {}], {
        duration: 550,
        delay: at * 14,
        easing: "cubic-bezier(.3,1.5,.5,1)",
        fill: "backwards",
      }),
    );
  }, []);

  const day = ribbon[selected];
  if (!day) return null;

  const heights = ribbonHeights(ribbon, line === null ? null : BigInt(line));
  const name = dayName(day.on, today);
  const everyday = BigInt(day.everyday);
  const bills = BigInt(day.bills);

  const spoken = [
    everyday > 0n ? `${formatMoney(everyday)} spent` : null,
    bills > 0n ? `${formatMoney(bills)} in bills` : null,
  ]
    .filter(Boolean)
    .join(", ");

  function pickAt(clientX: number) {
    const box = track.current?.getBoundingClientRect();
    if (!box) return;
    const at = Math.floor(((clientX - box.left) / box.width) * ribbon.length);
    setPicked(Math.max(0, Math.min(lived - 1, at)));
  }

  function onKeyDown(event: React.KeyboardEvent) {
    const next = {
      ArrowLeft: selected - 1,
      ArrowRight: selected + 1,
      Home: 0,
      End: lived - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setPicked(Math.max(0, Math.min(lived - 1, next)));
  }

  return (
    <div>
      <div
        ref={track}
        role="slider"
        tabIndex={0}
        aria-label="Spending by day"
        aria-valuemin={1}
        aria-valuemax={lived}
        aria-valuenow={selected + 1}
        aria-valuetext={`${name}: ${spoken || "nothing spent"}`}
        onKeyDown={onKeyDown}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          pickAt(event.clientX);
        }}
        onPointerMove={(event) => {
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            pickAt(event.clientX);
          }
        }}
        className="focus-visible:outline-on-hero relative mt-[22px] flex h-[76px] cursor-pointer touch-pan-y items-end gap-[3px] rounded-[6px] lg:h-[120px]"
      >
        {ribbon.map((entry, index) => {
          const bar = heights.bars[index]!;
          return (
            <span
              key={entry.on}
              data-ribbon-day={entry.on}
              className={cn(
                "relative min-h-1 flex-1 rounded-[4px] transition-[height,background-color] duration-500 motion-reduce:transition-none",
                entry.ahead
                  ? "bg-on-hero/22"
                  : index === selected
                    ? "bg-on-hero"
                    : "bg-on-hero/55",
              )}
              style={{ height: `${bar.height}%` }}
            >
              {/* Taller than the card has room for: a break says so. */}
              {bar.cut ? (
                <span className="bg-hero absolute -inset-x-px top-[9px] h-1 -skew-y-[18deg]" />
              ) : null}
              {entry.due ? (
                <span className="bg-on-hero absolute -top-[9px] left-1/2 size-[5px] -translate-x-1/2 rounded-full" />
              ) : null}
            </span>
          );
        })}
        {heights.line !== null ? (
          <span
            aria-hidden="true"
            className="border-on-hero/70 pointer-events-none absolute inset-x-0 border-t-[1.5px] border-dashed"
            style={{ bottom: `${heights.line}%` }}
          >
            <span className="bg-hero-bottom absolute right-0 bottom-1 rounded-[6px] px-[5px] text-xs leading-4 font-semibold">
              <Amount value={BigInt(line!)} whole /> a day
            </span>
          </span>
        ) : null}
      </div>

      <Link
        href={`/records?from=${day.on}&to=${day.on}`}
        className="focus-visible:outline-on-hero rounded-control mt-1 flex min-h-11 items-center justify-between gap-3 text-sm"
      >
        <span className="shrink-0">{name}</span>
        <span className="flex min-w-0 items-center text-right font-semibold">
          <span>
            {everyday > 0n ? (
              <>
                <Amount value={everyday} whole /> spent
              </>
            ) : null}
            {everyday > 0n && bills > 0n ? " + " : null}
            {bills > 0n ? (
              <>
                <Amount value={bills} whole /> in bills
              </>
            ) : null}
            {everyday === 0n && bills === 0n ? "Nothing spent" : null}
          </span>
          <ChevronRight
            className="ml-0.5 size-[18px] shrink-0"
            aria-hidden="true"
          />
        </span>
      </Link>
    </div>
  );
}
