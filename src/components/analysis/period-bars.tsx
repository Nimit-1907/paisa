"use client";

import * as React from "react";

import { DayLine } from "@/components/analysis/day-line";
import { useFormatMoney, useHaptic } from "@/components/profile-provider";
import {
  type BarGrab,
  BarStrip,
  useBarSlide,
} from "@/components/shared/bar-strip";
import {
  bucketLabel,
  bucketTitle,
  type Period,
  periodBuckets,
} from "@/lib/period";
import type { SeriesPoint } from "@/lib/queries/analysis";

/**
 * A week, a year or a range as bars: Activity's strip, taller and with its
 * days or months named under it. Tap or slide to any bar, and the line
 * above says what it was.
 */
export function PeriodBars({
  period,
  series,
  bucket,
  kind,
  today,
  recordsHref,
}: {
  period: Period;
  series: SeriesPoint[];
  bucket: "day" | "month";
  kind: "income" | "expense";
  today: string;
  recordsHref: (from: string, to: string) => string;
}) {
  const formatMoney = useFormatMoney();
  const tap = useHaptic();
  const row = React.useRef<HTMLDivElement>(null);
  const grab = React.useRef<BarGrab>(null);
  // Kept with what it was picked in, so another period starts on its biggest
  // while the same bars grow into the new ones.
  const view = `${kind}-${period.from}-${period.to}`;
  const [choice, setChoice] = React.useState({ view, index: -1 });
  const picked =
    choice.view === view && choice.index >= 0 ? choice.index : null;

  const byStart = new Map(
    series.map((point) => [point.on, BigInt(point[kind])]),
  );
  const bars = periodBuckets(period, bucket).map((span) => ({
    ...span,
    amount: byStart.get(span.on) ?? 0n,
  }));
  // The last one that has begun, or has something on it already.
  const last = Math.max(
    0,
    bars.findLastIndex((bar) => bar.on <= today || bar.amount > 0n),
  );
  const biggest = bars.reduce(
    (top, bar, index) => (bar.amount > bars[top]!.amount ? index : top),
    0,
  );
  const selected = picked ?? biggest;
  const bar = bars[selected]!;
  // The year only where the bars run into another.
  const named = bucketTitle(bar.on, bucket);
  const oneYear = period.from.slice(0, 4) === period.to.slice(0, 4);
  const title = `${
    bucket === "month" && oneYear ? named.replace(/ \d+$/, "") : named
  }${bar.partial ? " (part)" : ""}`;
  const verb = kind === "income" ? "received" : "spent";

  function pick(next: number) {
    const index = Math.max(0, Math.min(last, next));
    if (index === picked) return;
    if (grab.current?.on) tap(8);
    setChoice({ view, index });
  }
  const slide = useBarSlide({
    grab,
    bars: row,
    count: bars.length,
    onAt: pick,
  });

  // About one name for every 40px of a phone.
  const every = Math.ceil(bars.length / 7);
  const name = (index: number) => {
    const { on } = bars[index]!;
    if (bucket === "month" && bars.length === 12)
      return bucketLabel(on, bucket)[0];
    if (bars.length <= 7 && bucket === "day")
      return bucketTitle(on, bucket).slice(0, 3);
    return index % every === 0 ? bucketLabel(on, bucket) : null;
  };

  return (
    <>
      <DayLine
        name={picked === null ? `Biggest ${bucket}, ${title}` : title}
        amount={bar.amount}
        kind={kind}
        href={recordsHref(bar.from, bar.to)}
      />
      <div
        role="slider"
        tabIndex={0}
        aria-label={bucket === "day" ? "Day by day" : "Month by month"}
        aria-valuemin={1}
        aria-valuemax={last + 1}
        aria-valuenow={selected + 1}
        aria-valuetext={`${title}: ${
          bar.amount > 0n
            ? `${formatMoney(bar.amount)} ${verb}`
            : `nothing ${verb}`
        }`}
        className="cursor-pointer touch-pan-y rounded-[6px] pt-1 select-none"
        onKeyDown={(event) => {
          const next = {
            ArrowLeft: selected - 1,
            ArrowRight: selected + 1,
            Home: 0,
            End: last,
          }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          pick(next);
        }}
        {...slide}
      >
        <BarStrip
          ref={row}
          bars={bars.map(({ on, amount }) => ({
            value: Number(amount),
            ahead: on > today,
          }))}
          selected={selected}
          className="h-28"
        />
        <div
          aria-hidden="true"
          className="text-text-secondary flex h-6 items-end gap-[3px] text-xs"
        >
          {bars.map(({ on }, index) => (
            <span
              key={on}
              className="flex w-0 flex-1 justify-center whitespace-nowrap"
            >
              {name(index)}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}
