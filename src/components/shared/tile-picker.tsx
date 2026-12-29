"use client";

import { Tile } from "@/components/shared/tile";
import { cn } from "@/lib/utils";

export type TileOption = {
  id: string;
  name: string;
  icon: string | null;
  tint: string | null;
};

/** "Transport" fits a quarter of a phone; "Entertainment" does not. */
const LONG_WORD = 9;

/**
 * The grid of icon tiles: categories, accounts, icons, tints.
 *
 * One pattern for all four because they are the same question, "which of
 * these?", and the reference answers it the same way every time: a tile, a
 * name under it, and the soft accent with an accent border on the one
 * that is chosen.
 *
 * The whole cell is the target, not the tile inside it, so the tap area is
 * the full column width rather than 38px of tile.
 */
export function TilePicker({
  options,
  value,
  onChange,
  label,
  columns,
  multiple = false,
  tinted = false,
  extra,
  className,
}: {
  options: TileOption[];
  /** The chosen id, or the chosen ids when `multiple`. */
  value: string | string[] | null;
  onChange: (id: string) => void;
  label: string;
  /** Four, or three when a name has a word too long for a quarter. */
  columns?: 3 | 4;
  /** Checkboxes rather than radios, for the filter sheet. */
  multiple?: boolean;
  /** Categories are painted: their colour is how they are found. */
  tinted?: boolean;
  /** A last cell that is not one of the options, "More", "New category". */
  extra?: React.ReactNode;
  className?: string;
}) {
  const chosen = (id: string) =>
    Array.isArray(value) ? value.includes(id) : value === id;

  const long = options.some((option) =>
    option.name.split(/[\s-]+/).some((word) => word.length > LONG_WORD),
  );

  return (
    <div
      role={multiple ? "group" : "radiogroup"}
      aria-label={label}
      className={cn(
        "grid gap-2",
        (columns ?? (long ? 3 : 4)) === 4 ? "grid-cols-4" : "grid-cols-3",
        className,
      )}
    >
      {options.map((option) => {
        const active = chosen(option.id);

        return (
          <button
            key={option.id}
            type="button"
            role={multiple ? "checkbox" : "radio"}
            aria-checked={active}
            onClick={() => onChange(option.id)}
            className={cn(
              "rounded-control pressable flex min-h-[72px] flex-col items-center justify-center gap-1.5 py-2",
              "duration-[120ms] transition-[border-color,box-shadow] motion-reduce:transition-none",
              active
                ? "bg-accent-soft border-accent border"
                : "bg-surface border border-transparent",
            )}
          >
            <Tile
              tinted={tinted}
              tint={option.tint}
              icon={option.icon}
              size="md"
            />
            {/* Two lines before an ellipsis: "HDFC Savings" cut to "HDFC
                Sav…" left four accounts that all began the same way. */}
            <span className="text-text line-clamp-2 w-full text-center text-sm leading-tight font-medium tracking-[-0.01em] break-words hyphens-auto">
              {option.name}
            </span>
          </button>
        );
      })}

      {extra}
    </div>
  );
}

/**
 * The cell that is not an option: "More", "New category", "New account".
 *
 * Same box as a tile cell so the grid stays a grid, but a neutral tile and
 * no selected state, it opens something rather than being chosen.
 */
export function TileCell({
  icon: Icon,
  label,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-control pressable flex min-h-[72px] flex-col items-center justify-center gap-1.5 border border-transparent px-1 py-2"
    >
      <span
        aria-hidden="true"
        className="bg-surface-muted text-text rounded-control flex size-9 shrink-0 items-center justify-center"
      >
        <Icon className="size-[18px]" />
      </span>
      <span className="text-text w-full truncate text-center text-sm font-medium">
        {label}
      </span>
    </button>
  );
}
