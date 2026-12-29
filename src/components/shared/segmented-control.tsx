"use client";

import { cn } from "@/lib/utils";

/**
 * Expense | Income | Transfer, and every other two-to-four-way choice.
 *
 * Separate pills, the chosen one filled with the accent. They size to their
 * own words and scroll sideways if a set ever outgrows the row, so no label
 * is squeezed into an equal share.
 */
export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
  tone = "plain",
  className,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (next: T) => void;
  /** Names the group for a screen reader. */
  label: string;
  /** `hero`: on the violet, one dark track with the chosen pill white. */
  tone?: "plain" | "hero";
  className?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        tone === "hero"
          ? "rounded-segment flex bg-black/15"
          : "-m-0.5 flex gap-2 overflow-x-auto p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      {options.map((option) => {
        const active = option.value === value;

        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={cn(
              // 44px, not the 32 the reference draws. This is a control a
              // thumb hits on the screen it is used most (the add sheet),
              // and CLAUDE.md's floor is not negotiable against a mockup.
              "rounded-segment pressable flex h-11 shrink-0 items-center justify-center px-3.5 text-sm font-semibold",
              tone === "hero"
                ? cn(
                    "max-[345px]:px-1.5 focus-visible:outline-on-hero px-3",
                    active ? "bg-on-hero text-hero" : "text-on-hero",
                  )
                : active
                  ? "bg-accent text-on-accent"
                  : "bg-surface text-text hoverable:bg-surface-muted",
            )}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
