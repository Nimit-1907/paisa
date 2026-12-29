"use client";

import * as React from "react";

import Link from "next/link";

import { ChartCard } from "@/components/analysis/chart-shell";
import { Amount } from "@/components/shared/amount";
import { Tile } from "@/components/shared/tile";
import { Button } from "@/components/ui/button";
import type { CategorySlice } from "@/lib/queries/analysis";

/** The ones that matter; the rest are behind Show all. */
const SHOWN = 5;

/**
 * Where it went, largest first.
 *
 * Bars rather than a ring: lengths on one baseline compare at a glance, and
 * a ring needs a colour per category and a key to read them by. The share
 * is written out, so nothing depends on judging a length.
 */
export function CategoryBars({
  slices,
  total,
  kind,
  recordsHref,
  className,
}: {
  slices: CategorySlice[];
  /** Minor units as text, matching what the slices add up to. */
  total: string;
  kind: "income" | "expense";
  recordsHref: (categoryId: string) => string;
  className?: string;
}) {
  const whole = BigInt(total);
  const ranked = [...slices].sort((a, b) =>
    BigInt(b.total) > BigInt(a.total) ? 1 : -1,
  );
  const biggest = BigInt(ranked[0]?.total ?? "0");

  const [all, setAll] = React.useState(false);
  // One row behind a button would take the button's own height to hide.
  const folds = ranked.length > SHOWN + 1;
  const shown = folds && !all ? ranked.slice(0, SHOWN) : ranked;

  return (
    <ChartCard
      title={kind === "income" ? "Income by category" : "Spending by category"}
      subtitle={`${slices.length} ${slices.length === 1 ? "category" : "categories"}`}
      className={className}
    >
      <ul className="divide-hairline divide-y">
        {shown.map((slice) => {
          const amount = BigInt(slice.total);
          return (
            <li key={slice.categoryId}>
              <Link
                href={recordsHref(slice.categoryId)}
                className="hoverable:bg-surface-muted rounded-control -mx-2 flex items-center gap-3 px-2 py-3"
              >
                <Tile tinted tint={slice.tint} icon={slice.icon} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-3">
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {slice.name}
                    </span>
                    <span className="text-text-secondary shrink-0 text-sm tabular-nums">
                      {shareText(amount, whole)}
                    </span>
                    <span className="shrink-0 font-semibold">
                      <Amount value={amount} signDisplay="never" />
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className="bg-bar-muted mt-2 block h-2 overflow-hidden rounded-full"
                  >
                    <span
                      className="bg-accent block h-full rounded-full"
                      style={{
                        width: `${biggest > 0n ? Number((amount * 100n) / biggest) : 0}%`,
                      }}
                    />
                  </span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {folds ? (
        <Button
          variant="ghost"
          size="touch"
          className="mt-1 w-full"
          aria-expanded={all}
          onClick={() => setAll((open) => !open)}
        >
          {all ? "Show fewer" : `Show all ${ranked.length}`}
        </Button>
      ) : null}
    </ChartCard>
  );
}

/** "11%", or "<1%" for something small that is still not nothing. */
function shareText(amount: bigint, whole: bigint): string {
  if (whole <= 0n || amount <= 0n) return "0%";
  const share = Number((amount * 100n) / whole);
  return share === 0 ? "<1%" : `${share}%`;
}
