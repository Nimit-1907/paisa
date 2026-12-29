"use client";

import { SlidersHorizontal, X } from "@/components/icons";
import { Amount } from "@/components/shared/amount";
import type { DaySums, Kind } from "@/lib/day-bars";
import { cn } from "@/lib/utils";

const KINDS: { kind: Kind; label: string }[] = [
  { kind: "expense", label: "Spent" },
  { kind: "income", label: "Received" },
  { kind: "transfer", label: "Transfers" },
];

/**
 * What the month came to, and the way to see only one kind of it.
 *
 * One bar rather than a card and a row of filters: the figure somebody looks
 * at is the one they want to look into, so it is the button.
 */
export function TotalsBar({
  totals,
  counts,
  chosen,
  filters,
  onChoose,
  onFilter,
}: {
  totals: DaySums;
  counts: Record<Kind, number>;
  chosen: readonly Kind[];
  /** How many filters are on, the kind left out: the bar says that itself. */
  filters: number;
  onChoose: (kind: Kind) => void;
  onFilter: () => void;
}) {
  return (
    <div
      role="group"
      aria-label="Show"
      className="bg-surface rounded-card grid grid-cols-[repeat(3,minmax(0,1fr))_46px] p-1"
    >
      {KINDS.map(({ kind, label }, index) => {
        const on = chosen.includes(kind);
        const amount = BigInt(totals[kind]);
        const beside = on || chosen.includes(KINDS[index - 1]?.kind as Kind);
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={on}
            disabled={counts[kind] === 0 && !on}
            onClick={() => onChoose(kind)}
            className={cn(
              "rounded-control relative min-h-[54px] py-1 pl-2.5 max-[340px]:pl-1.5 text-left leading-[1.25] transition-colors disabled:opacity-45",
              on && "bg-background text-accent dark:bg-surface-muted shadow-sm",
              // A hairline between two that are both off.
              index > 0 &&
                !beside &&
                "before:bg-hairline before:absolute before:inset-y-3 before:left-0 before:w-px",
            )}
          >
            <span className="block text-lg leading-[1.25] font-semibold tracking-[-0.02em] whitespace-nowrap max-[340px]:text-base max-[340px]:leading-[22px]">
              <Amount
                value={amount}
                signDisplay="never"
                whole
                // Six figures do not fit a third of a phone.
                compact={amount >= 10_000_000n}
              />
            </span>
            <span className={cn("block text-sm", !on && "text-text-secondary")}>
              {label}
            </span>
            {on ? (
              <X
                className="absolute right-1.5 bottom-2 size-3.5"
                aria-hidden="true"
              />
            ) : null}
          </button>
        );
      })}

      <button
        type="button"
        onClick={onFilter}
        aria-label={filters > 0 ? `Filter, ${filters} on` : "Filter"}
        className={cn(
          "rounded-control relative flex items-center justify-center",
          filters > 0
            ? "bg-accent-soft text-accent"
            : "before:bg-hairline before:absolute before:inset-y-3 before:left-0 before:w-px",
        )}
      >
        <SlidersHorizontal className="size-[22px]" aria-hidden="true" />
      </button>
    </div>
  );
}
