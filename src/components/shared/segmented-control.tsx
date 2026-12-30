"use client";

import * as React from "react";

import { Glide } from "@/components/shared/glide";
import { choicePill } from "@/lib/choice-pill";
import { cn } from "@/lib/utils";

/**
 * Expense | Income | Transfer, and every other two-to-four-way choice.
 *
 * Separate pills, the chosen one in soft violet with an outline. They size to their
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
  const group = React.useId();

  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        tone === "hero"
          ? "rounded-segment isolate flex bg-black/15"
          : "isolate -mx-0.5 flex gap-2 overflow-x-auto p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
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
              "rounded-segment pressable relative flex h-11 shrink-0 items-center justify-center px-3.5 text-sm font-semibold",
              tone === "hero"
                ? cn(
                    "max-[345px]:px-1.5 focus-visible:outline-on-hero px-3",
                    active ? "text-hero" : "text-on-hero",
                  )
                : active
                  ? "text-accent"
                  : choicePill(false),
            )}
          >
            {active ? (
              <Glide
                group={group}
                className={tone === "hero" ? "bg-on-hero" : choicePill(true)}
              />
            ) : null}
            <span className="relative z-10">{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
