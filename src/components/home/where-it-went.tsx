"use client";

import * as React from "react";

import { Amount } from "@/components/shared/amount";
import { CATEGORY_ROW, CategoryLine } from "@/components/shared/category-line";
import { dayName } from "@/lib/day-name";
import type { CategorySlice } from "@/lib/queries/analysis";
import type { TopSpend } from "@/lib/queries/transactions";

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
        return (
          <li key={category.categoryId}>
            <button
              type="button"
              aria-expanded={expanded}
              aria-controls={panel}
              onClick={() => setOpen(expanded ? null : category.categoryId)}
              className={CATEGORY_ROW}
            >
              <CategoryLine
                category={category}
                biggest={biggest}
                expanded={expanded}
              />
            </button>
            <ul
              id={panel}
              hidden={!expanded}
              aria-label={`Largest in ${category.name}`}
              className="bg-surface divide-hairline rounded-toast mb-2.5 ml-[52px] divide-y px-3.5 py-0.5"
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
