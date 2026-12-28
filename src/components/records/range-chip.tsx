"use client";

import { CalendarRange, X } from "@/components/icons";

/**
 * Stands in for the month switcher while the list shows a date range.
 *
 * The range came from the filters, so the arrows that step a month would
 * step something that is not on screen. The chip says what is, and its ×
 * goes back to the month.
 */
export function RangeChip({
  label,
  onClear,
}: {
  label: string;
  onClear: () => void;
}) {
  return (
    <div className="flex items-center pb-2">
      <span className="bg-surface border-accent inline-flex min-h-11 items-center gap-2 rounded-full border-2 pr-1 pl-3.5 text-sm font-semibold">
        <CalendarRange className="size-4 shrink-0" aria-hidden="true" />
        <span>{label}</span>
        <button
          type="button"
          onClick={onClear}
          aria-label={`Clear ${label} and show the month`}
          className="hoverable:bg-surface-muted inline-flex size-9 items-center justify-center rounded-full"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </span>
    </div>
  );
}
