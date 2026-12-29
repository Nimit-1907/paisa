"use client";

import * as React from "react";

import { ChevronRight } from "@/components/icons";
import { Amount } from "@/components/shared/amount";
import { Tile } from "@/components/shared/tile";
import { dayName } from "@/lib/day-name";
import type { CategorySlice } from "@/lib/queries/analysis";
import type { TopSpend } from "@/lib/queries/transactions";
import { cn } from "@/lib/utils";

/** The largest categories. Each opens on the spends that made it large. */
export function WhereItWent({
  categories,
  spends,
  today,
}: {
  /** Largest first, each with the colour it has on this page. */
  categories: CategorySlice[];
  spends: Record<string, TopSpend[]>;
  today: string;
}) {
  const id = React.useId();
  const [open, setOpen] = React.useState<string | null>(null);
  const biggest = BigInt(categories[0]?.total ?? "0");

  return (
    <ul>
      {categories.map((category) => {
        const expanded = open === category.categoryId;
        const panel = `${id}-${category.categoryId}`;
        const share =
          biggest > 0n
            ? Number((BigInt(category.total) * 1000n) / biggest) / 10
            : 0;
        return (
          <li key={category.categoryId}>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={panel}
              onClick={() => setOpen(expanded ? null : category.categoryId)}
              className="flex min-h-16 w-full items-center gap-3 py-2 text-left"
            >
              <Tile
                tinted
                tint={category.tint}
                icon={category.icon}
                size="lg"
              />
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-2 font-semibold">
                  <span className="truncate">{category.name}</span>
                  <span className="shrink-0">
                    <Amount value={BigInt(category.total)} whole />
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className="bg-surface-muted mt-[7px] block h-2 overflow-hidden rounded-full"
                >
                  <span
                    className="bg-accent block h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none"
                    style={{ width: `${share}%` }}
                  />
                </span>
              </span>
              <ChevronRight
                className={cn(
                  "text-text-secondary size-[18px] shrink-0 transition-transform duration-200 motion-reduce:transition-none",
                  expanded && "rotate-90",
                )}
                aria-hidden="true"
              />
            </button>
            <ul
              id={panel}
              hidden={!expanded}
              aria-label={`Largest in ${category.name}`}
              className="bg-surface divide-hairline rounded-toast mb-2.5 ml-14 divide-y px-3.5 py-0.5"
            >
              {(spends[category.categoryId] ?? []).map((spend) => (
                <li
                  key={spend.id}
                  className="flex justify-between gap-2.5 py-[9px] text-sm"
                >
                  <span className="min-w-0">
                    {spend.name ? `${spend.name}, ` : ""}
                    <span className="text-text-secondary">
                      {dayName(spend.on, today)}
                    </span>
                  </span>
                  <span className="shrink-0 font-semibold">
                    <Amount value={BigInt(spend.amount)} paise="trim" />
                  </span>
                </li>
              ))}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
