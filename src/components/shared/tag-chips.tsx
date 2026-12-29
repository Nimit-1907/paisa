"use client";

import { X } from "@/components/icons";

import { PRESSABLE } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Tags as chips that press on and off: on a record, and in the filters.
 * A chosen one carries the accent fill and an ×, which is what *selected*
 * means everywhere in Paisa.
 */
export function TagChips({
  label,
  names,
  isOn,
  onToggle,
  full = false,
}: {
  /** The group's accessible name. */
  label: string;
  names: string[];
  isOn: (name: string) => boolean;
  onToggle: (name: string) => void;
  /** No more can be chosen: the ones not on are disabled. */
  full?: boolean;
}) {
  if (names.length === 0) return null;
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {names.map((name) => {
        const on = isOn(name);
        return (
          <button
            key={name}
            type="button"
            aria-pressed={on}
            disabled={!on && full}
            onClick={() => onToggle(name)}
            className={cn(
              PRESSABLE,
              "flex h-11 max-w-full items-center gap-1.5 rounded-full border px-3.5 text-sm font-semibold disabled:opacity-50",
              on
                ? "chosen border-transparent"
                : "bg-surface-muted text-text-secondary border-transparent",
            )}
          >
            {on ? <X className="size-3.5 shrink-0" aria-hidden="true" /> : null}
            <span className="truncate">{name}</span>
          </button>
        );
      })}
    </div>
  );
}
