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
 * One row rather than a card and a row of filters: the figure somebody looks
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
      className="grid grid-cols-[repeat(3,minmax(0,1fr))_44px]"
    >
      {KINDS.map(({ kind, label }) => {
        const on = chosen.includes(kind);
        const amount = BigInt(totals[kind]);
        return (
          <button
            key={kind}
            type="button"
            aria-pressed={on}
            disabled={counts[kind] === 0 && !on}
            onClick={() => onChoose(kind)}
            className={cn(
              "rounded-control relative min-h-[52px] py-1 pl-2 max-[340px]:pl-1.5 text-left leading-[1.25] transition-colors disabled:opacity-45",
              on && "bg-accent-soft text-accent",
            )}
          >
            <span className="block text-base leading-6 font-semibold tracking-[-0.02em] whitespace-nowrap max-[340px]:text-sm max-[340px]:leading-6">
              <Amount
                value={amount}
                signDisplay="never"
                whole
                // Seven figures do not fit a third of a phone.
                compact={amount >= 100_000_000n}
              />
            </span>
            <span
              className={cn(
                "flex items-center gap-1 text-sm",
                !on && "text-text-secondary",
              )}
            >
              {label}
              {on ? (
                <X
                  className="size-3.5 shrink-0 max-[340px]:hidden"
                  aria-hidden="true"
                />
              ) : null}
            </span>
          </button>
        );
      })}

      <button
        type="button"
        onClick={onFilter}
        aria-label={filters > 0 ? `Filter, ${filters} on` : "Filter"}
        className={cn(
          "rounded-control flex min-h-11 items-center justify-center self-center",
          filters > 0 && "bg-accent-soft text-accent",
        )}
      >
        <SlidersHorizontal className="size-[22px]" aria-hidden="true" />
      </button>
    </div>
  );
}
