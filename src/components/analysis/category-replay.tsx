"use client";

import * as React from "react";

import { useFormatMoney, useHaptic } from "@/components/profile-provider";
import { Amount } from "@/components/shared/amount";
import {
  type BarGrab,
  BarStrip,
  useBarSlide,
} from "@/components/shared/bar-strip";
import { CATEGORY_ROW, CategoryLine } from "@/components/shared/category-line";
import { bucketTitle } from "@/lib/period";
import type { CategorySlice } from "@/lib/queries/analysis";
import { type Replay, replayAt } from "@/lib/replay";
import { cn } from "@/lib/utils";

/** How many rows it has room for, and how tall one is (`min-h-14`). */
const ROWS = 6;
const ROW = 56;

/** Seconds for one step, and the least and most for the whole of it. */
const STEP = 0.17;
const SHORTEST = 2.4;
const LONGEST = 5;

/**
 * The period from its first record on: every category grows day by day, and
 * one that overtakes another moves up past it. It plays once by itself and
 * then waits; the strip slides to any day. With less motion asked for, it
 * opens on the last day and only slides.
 */
export function CategoryReplay({
  replay,
  categories,
  bucket,
  kind,
}: {
  replay: Replay;
  categories: CategorySlice[];
  bucket: "day" | "month";
  kind: "income" | "expense";
}) {
  const formatMoney = useFormatMoney();
  const tap = useHaptic();
  // Read at once and not through the hook, which answers "less" until it
  // knows: that drew the last day for a moment before the first. A tap opens
  // this, so there is always a window to ask.
  const [calm] = React.useState(
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const { steps } = replay;
  const count = steps.length;

  const [at, setAt] = React.useState(0);
  const frame = React.useRef(0);
  const root = React.useRef<HTMLDivElement>(null);
  const strip = React.useRef<HTMLDivElement>(null);
  const grab = React.useRef<BarGrab>(null);

  React.useEffect(() => {
    root.current?.closest("section")?.scrollIntoView({
      block: "start",
      behavior: calm ? "auto" : "smooth",
    });
    if (calm) {
      setAt(count);
      return;
    }
    const ms = Math.max(SHORTEST, Math.min(LONGEST, count * STEP)) * 1000;
    let start = 0;
    frame.current = requestAnimationFrame(function step(now) {
      start ||= now;
      const part = Math.min(1, (now - start) / ms);
      setAt(part * count);
      if (part < 1) frame.current = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame.current);
  }, [calm, count]);

  const step = Math.max(0, Math.min(count - 1, Math.ceil(at) - 1));
  function goTo(index: number) {
    cancelAnimationFrame(frame.current);
    const next = Math.max(0, Math.min(count - 1, index));
    if (grab.current?.on && next !== step) tap(5);
    setAt(next + 1);
  }
  const slide = useBarSlide({ grab, bars: strip, count, onAt: goTo });

  const standing = replayAt(
    replay,
    categories.map((category) => category.categoryId),
    at,
  );
  const places = new Map(
    standing.map(({ id, amount }, place) => [id, { place, amount }]),
  );
  const biggest = standing[0]?.amount ?? 0n;
  const soFar = standing.reduce((sum, { amount }) => sum + amount, 0n);
  const verb = kind === "income" ? "received" : "spent";
  const name = steps[step] ? bucketTitle(steps[step].on, bucket) : "";

  return (
    <div ref={root}>
      <div className="border-hairline mb-1 border-b pt-2 pb-1.5">
        <div
          role="slider"
          tabIndex={0}
          aria-label="Replay"
          aria-valuemin={1}
          aria-valuemax={count}
          aria-valuenow={step + 1}
          aria-valuetext={`${name}: ${formatMoney(soFar)} ${verb} so far`}
          className="cursor-pointer touch-pan-y rounded-[6px] select-none"
          onKeyDown={(event) => {
            const next = {
              ArrowLeft: step - 1,
              ArrowRight: step + 1,
              Home: 0,
              End: count - 1,
            }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            goTo(next);
          }}
          {...slide}
        >
          <BarStrip
            ref={strip}
            bars={steps.map(({ amount }, index) => ({
              value: amount,
              ahead: index > step,
            }))}
            selected={step}
            className="h-11"
          />
        </div>
        <p className="flex min-h-8 items-center justify-between gap-3 pt-1.5 text-sm whitespace-nowrap">
          <span className="font-semibold">{name}</span>
          <span className="text-text-secondary">
            <span className="text-text font-semibold">
              <Amount value={soFar} signDisplay="never" whole />
            </span>{" "}
            {verb} so far
          </span>
        </p>
      </div>

      <ul
        className="relative isolate overflow-hidden"
        style={{ height: Math.min(ROWS, categories.length) * ROW }}
      >
        {categories.map((category) => {
          const { place, amount } = places.get(category.categoryId)!;
          const hidden = place >= ROWS || amount <= 0n;
          return (
            <li
              key={category.categoryId}
              aria-hidden={hidden || undefined}
              className={cn(
                CATEGORY_ROW,
                // Solid, so the one passing covers the one it passes.
                "bg-background absolute inset-x-0 top-0 transition-[transform,opacity] duration-[380ms,80ms] ease-out motion-reduce:transition-none",
                hidden && "opacity-0",
              )}
              style={{
                transform: `translateY(${Math.min(place, ROWS) * ROW}px)`,
                zIndex: categories.length - place,
              }}
            >
              <CategoryLine
                category={{ ...category, total: amount.toString() }}
                biggest={biggest}
                still={false}
              />
            </li>
          );
        })}
      </ul>
    </div>
  );
}
