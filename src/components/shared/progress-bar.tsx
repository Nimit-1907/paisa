"use client";

import { useFirstFill } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * How much of a budget has gone.
 *
 * Violet while there is room, amber from 80%, red over the limit. The
 * colour is never alone: every place that draws one of these says in words
 * beside it what is left, or by how much it is over.
 *
 * With `pace` (a budget, in a month that has begun) amber is about speed
 * rather than size: it comes on once spending is ahead of the month, and a
 * tick on the track marks where the month has got to. 74% of Groceries on
 * the 18th is ahead of a month that is 60% gone, and that is worth saying
 * before 80%.
 *
 * Fills once on first view, 500ms, and only on the way in: a bar that
 * re-ran its fill on every render would redraw itself whenever something
 * unrelated on the screen changed. It animates from zero rather than from
 * its last value because the figure beside it counts up at the same time,
 * and the two moving together is what makes the pair read as one fact.
 */
export function ProgressBar({
  percent,
  label,
  pace = null,
  tone = "limit",
  className,
}: {
  /** 0–100+. Values over 100 clamp the bar but change its colour. */
  percent: number;
  /** Names the bar for a screen reader; the visible text is beside it. */
  label: string;
  /** How far through its month the budget is, 0–100. See above. */
  pace?: number | null;
  /**
   * `towards` for a goal, where nearly full is good news: violet all the
   * way, and green once it is reached.
   */
  tone?: "limit" | "towards";
  className?: string;
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  // Zero for a frame, then the real width, and straight to it under
  // reduced motion, with no flash of full in between. See lib/motion.ts.
  const width = useFirstFill(clamped);
  const over = percent > 100;
  const close =
    pace === null
      ? percent >= 80 && percent <= 100
      : percent > pace && percent <= 100;
  const tick = pace !== null && pace > 0 && pace < 100 ? pace : null;

  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn(
        "bg-bar-muted relative h-2 overflow-hidden rounded-full",
        className,
      )}
    >
      <div
        className={cn(
          "h-full rounded-full",
          "duration-500 ease-out transition-[width] motion-reduce:transition-none",
          tone === "towards"
            ? percent >= 100
              ? "bg-income"
              : "bg-accent"
            : over
              ? "bg-expense"
              : close
                ? "bg-bar-warning"
                : "bg-accent",
        )}
        style={{ width: `${width}%` }}
      />
      {tick !== null ? (
        <span
          aria-hidden="true"
          className="bg-text-secondary absolute inset-y-0 w-0.5"
          style={{ left: `${tick}%` }}
        />
      ) : null}
    </div>
  );
}
