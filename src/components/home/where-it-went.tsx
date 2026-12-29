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
  /** Read when a category is opened, so the page never waits for them. */
  spends: Promise<Record<string, TopSpend[]> | null>;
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
              {expanded ? (
                <React.Suspense fallback={<li className="h-[38px]" />}>
                  <Spends
                    spends={spends}
                    categoryId={category.categoryId}
                    today={today}
                  />
                </React.Suspense>
              ) : null}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

function Spends({
  spends,
  categoryId,
  today,
}: {
  spends: Promise<Record<string, TopSpend[]> | null>;
  categoryId: string;
  today: string;
}) {
  const all = React.use(spends);
  if (!all) {
    return (
      <li className="text-text-secondary py-[9px] text-sm">
        Could not load these. Reload to try again
      </li>
    );
  }

  return (all[categoryId] ?? []).map((spend) => (
    <li
      key={spend.id}
      className="flex justify-between gap-2.5 py-[9px] text-sm"
    >
      <span className="min-w-0">
        {spend.name ? `${spend.name}, ` : ""}
        <span className="text-text-secondary">{dayName(spend.on, today)}</span>
      </span>
      <span className="shrink-0 font-semibold">
        <Amount value={BigInt(spend.amount)} paise="trim" />
      </span>
    </li>
  ));
}
