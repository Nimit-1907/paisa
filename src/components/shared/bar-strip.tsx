"use client";

import * as React from "react";

import { barHeights } from "@/lib/day-bars";
import { cn } from "@/lib/utils";

/** A finger has to go this far sideways before the bars take it. */
const SIDEWAYS = 6;

/** The bars themselves: one is chosen, and a very tall one is drawn cut. */
export const BarStrip = React.forwardRef<
  HTMLDivElement,
  {
    bars: { value: number; ahead?: boolean }[];
    selected: number;
    className?: string;
  }
>(function BarStrip({ bars, selected, className }, ref) {
  const heights = barHeights(bars.map((bar) => bar.value));
  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={cn("flex items-end gap-[3px]", className)}
    >
      {bars.map((bar, index) => (
        <span
          // By place, not by day: another month grows out of this one.
          key={index}
          className={cn(
            "relative min-h-[3px] flex-1 rounded-[3px] transition-[height,background-color] duration-200 motion-reduce:transition-none",
            index === selected ? "bg-accent" : "bg-day-bar",
            bar.ahead && "opacity-45",
          )}
          style={{ height: `${heights[index]!.height}%` }}
        >
          {heights[index]!.cut ? (
            <span className="bg-background absolute -inset-x-0.5 top-[7px] h-[3px] -rotate-[18deg]" />
          ) : null}
        </span>
      ))}
    </div>
  );
});

/** Where a finger took hold, and whether it is sliding yet. */
export type BarGrab = { id: number; x: number; on: boolean } | null;

/**
 * A tap or a sideways slide along the bars, as a place in the row.
 *
 * A finger takes them by those two only, so scrolling past them moves
 * nothing. Spread on the element around the bars, which needs `touch-pan-y`.
 */
export function useBarSlide({
  grab,
  bars,
  count,
  onAt,
  onEnd,
}: {
  /** Owned by the caller, which may need to know that a slide is on. */
  grab: React.RefObject<BarGrab>;
  bars: React.RefObject<HTMLDivElement | null>;
  count: number;
  onAt: (index: number) => void;
  onEnd?: () => void;
}) {
  function at(clientX: number) {
    const box = bars.current!.getBoundingClientRect();
    onAt(Math.floor(((clientX - box.left) / box.width) * count));
  }
  function letGo(event: React.PointerEvent) {
    if (grab.current?.id !== event.pointerId) return;
    grab.current = null;
    onEnd?.();
  }

  return {
    onPointerDownCapture(event: React.PointerEvent) {
      // A slide that drifts down is not a pull to refresh.
      event.stopPropagation();
      // A second finger moves nothing.
      if (grab.current) return;
      grab.current = {
        id: event.pointerId,
        x: event.clientX,
        on: event.pointerType === "mouse",
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      if (grab.current.on) at(event.clientX);
    },
    onPointerMove(event: React.PointerEvent) {
      if (grab.current?.id !== event.pointerId) return;
      if (Math.abs(event.clientX - grab.current.x) > SIDEWAYS) {
        grab.current.on = true;
      }
      if (grab.current.on) at(event.clientX);
    },
    onPointerUp(event: React.PointerEvent) {
      if (grab.current?.id === event.pointerId && !grab.current.on) {
        at(event.clientX);
      }
      letGo(event);
    },
    onPointerCancel: letGo,
  };
}
