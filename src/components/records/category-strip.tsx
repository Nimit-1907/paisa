"use client";

import * as React from "react";

import { DynamicIcon } from "@/components/shared/dynamic-icon";
import type { CategoryOption } from "@/components/shared/entry-pickers";
import { CategoryPicker } from "@/components/shared/picker-button";
import { cn } from "@/lib/utils";

/** Enough to cover most spends without turning the strip into the list. */
const SHOWN = 8;

/**
 * Category in one tap: the likely ones along a strip, then All.
 *
 * The order is the caller's, the usual ones for this time of day first. A
 * category chosen from All joins the front when it is not already on the
 * strip, so what is selected is always somewhere to be seen.
 */
export function CategoryStrip({
  id,
  categories,
  value,
  onChange,
  hint,
  invalid,
}: {
  id: string;
  categories: CategoryOption[];
  value: string;
  onChange: (id: string) => void;
  hint?: string;
  invalid?: boolean;
}) {
  const strip = React.useRef<HTMLDivElement>(null);
  const likely = categories.slice(0, SHOWN);
  const chosen = categories.find((category) => category.id === value);
  const shown =
    chosen && !likely.includes(chosen) ? [chosen, ...likely] : likely;

  // A category filled in by a quick add or an edit can be off to the side.
  React.useEffect(() => {
    strip.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView({ inline: "nearest", block: "nearest" });
  }, [value]);

  return (
    <div
      ref={strip}
      role="group"
      aria-label="Category"
      className="-mx-4 flex shrink-0 gap-1 overflow-x-auto px-4 pt-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {shown.map((category) => {
        const active = category.id === value;
        return (
          <button
            key={category.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(category.id)}
            className={cn(
              "pressable flex min-w-[72px] max-w-[120px] shrink-0 flex-col items-center gap-1 text-sm",
              active ? "font-semibold" : "text-text-secondary",
            )}
          >
            <span
              className={cn(
                "flex size-12 items-center justify-center rounded-full",
                active
                  ? "bg-accent text-on-accent"
                  : "bg-surface-muted text-text",
                invalid && "ring-expense ring-2",
              )}
            >
              <DynamicIcon name={category.icon} className="size-[22px]" />
            </span>
            <span className="max-w-full truncate px-0.5">{category.name}</span>
          </button>
        );
      })}
      <CategoryPicker
        id={id}
        look="tile"
        categories={categories}
        value={value}
        onChange={onChange}
        hint={hint}
        invalid={invalid}
      />
    </div>
  );
}
