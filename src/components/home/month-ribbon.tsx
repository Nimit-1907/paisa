"use client";

import * as React from "react";

import { Amount } from "@/components/shared/amount";
import { useFormatMoney } from "@/components/profile-provider";
import { dateFormat } from "@/lib/date-format";
import { type RibbonDay, ribbonHeights } from "@/lib/month-ribbon";
import { cn } from "@/lib/utils";

const LONG_DAY = dateFormat({
  timeZone: "UTC",
  weekday: "short",
  day: "numeric",
  month: "short",
});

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
  /** What a day may cost and stay in budget, minor units, or null. */
  line: string | null;
  today: string;
}) {
  const formatMoney = useFormatMoney();
  const track = React.useRef<HTMLDivElement>(null);
  const lived = Math.max(1, ribbon.filter((day) => !day.ahead).length);
  const [picked, setPicked] = React.useState<number | null>(null);
  const selected = Math.min(picked ?? lived - 1, lived - 1);
  const day = ribbon[selected];
  if (!day) return null;

  const heights = ribbonHeights(ribbon, line === null ? null : BigInt(line));
  const name =
    day.on === today
      ? "Today"
      : LONG_DAY.format(new Date(`${day.on}T00:00:00Z`));
  const everyday = BigInt(day.everyday);
  const bills = BigInt(day.bills);
  const hasBills = ribbon.some((entry) => entry.bills !== "0");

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
    <div className="mt-6">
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
        className="focus-visible:outline-on-hero relative flex h-16 cursor-pointer touch-pan-y items-end gap-[3px] rounded-[6px]"
      >
        {heights.line !== null ? (
          <span
            aria-hidden="true"
            className="border-on-hero pointer-events-none absolute inset-x-0 border-t border-dashed opacity-60"
            style={{ bottom: `${heights.line}%` }}
          />
        ) : null}
        {ribbon.map((entry, index) => (
          <span
            key={entry.on}
            className={cn(
              "bg-on-hero relative min-h-[3px] flex-1 rounded-[2px]",
              entry.ahead
                ? "opacity-25"
                : index === selected
                  ? "opacity-100"
                  : "opacity-60",
            )}
            style={{ height: `${heights.bars[index]}%` }}
          >
            {entry.bills !== "0" ? (
              <span className="bg-on-hero absolute -top-2 left-1/2 size-1 -translate-x-1/2 rounded-full" />
            ) : null}
          </span>
        ))}
      </div>
      <p className="mt-3 flex justify-between gap-3 text-sm">
        <span>{name}</span>
        <span className="text-right font-semibold">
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
      </p>
      {heights.line !== null || hasBills ? (
        <p aria-hidden="true" className="mt-1.5 flex gap-4 text-sm">
          {heights.line !== null ? (
            <span className="flex items-center gap-1.5">
              <span className="border-on-hero w-3.5 border-t border-dashed" />
              Daily budget
            </span>
          ) : null}
          {hasBills ? (
            <span className="flex items-center gap-1.5">
              <span className="bg-on-hero size-1 rounded-full" />
              Bill day
            </span>
          ) : null}
        </p>
      ) : null}
    </div>
  );
}
