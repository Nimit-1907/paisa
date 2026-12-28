"use client";

import Link from "next/link";

import { ChartCard } from "@/components/analysis/chart-shell";
import { Amount } from "@/components/shared/amount";
import { Tile } from "@/components/shared/tile";
import type { CategorySlice } from "@/lib/queries/analysis";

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

  return (
    <ChartCard
      title={kind === "income" ? "Income by category" : "Spending by category"}
      subtitle={`${slices.length} ${slices.length === 1 ? "category" : "categories"}`}
      className={className}
    >
      <ul className="divide-hairline divide-y">
        {ranked.map((slice) => {
          const amount = BigInt(slice.total);
          return (
            <li key={slice.categoryId}>
              <Link
                href={recordsHref(slice.categoryId)}
                className="hoverable:bg-surface-muted rounded-control -mx-2 flex items-center gap-3 px-2 py-3"
              >
                <Tile icon={slice.icon} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline gap-3">
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {slice.name}
                    </span>
                    <span className="text-text-secondary shrink-0 text-sm tabular-nums">
                      {whole > 0n ? Number((amount * 100n) / whole) : 0}%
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
    </ChartCard>
  );
}
