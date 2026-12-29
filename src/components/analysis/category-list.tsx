"use client";

import * as React from "react";

import Link from "next/link";

import { CATEGORY_ROW, CategoryLine } from "@/components/shared/category-line";
import { Button } from "@/components/ui/button";
import { shareText } from "@/lib/insight";
import type { CategorySlice } from "@/lib/queries/analysis";
import { cn } from "@/lib/utils";

/** The ones that matter; the rest are behind Show all. */
const SHOWN = 5;

/**
 * Where it went, largest first: Home's rows with the share written out.
 *
 * Lengths on one baseline rather than a ring, which needs a colour for each
 * category and a key to read them by.
 */
export function CategoryList({
  slices,
  total,
  recordsHref,
}: {
  slices: CategorySlice[];
  /** Minor units as text, matching what the slices add up to. */
  total: string;
  recordsHref: (categoryId: string) => string;
}) {
  const ranked = [...slices].sort((a, b) =>
    BigInt(b.total) > BigInt(a.total) ? 1 : -1,
  );
  const biggest = BigInt(ranked[0]?.total ?? "0");

  const [all, setAll] = React.useState(false);
  // One row behind a button would take the button's own height to hide.
  const folds = ranked.length > SHOWN + 1;
  const shown = folds && !all ? ranked.slice(0, SHOWN) : ranked;

  return (
    <>
      <ul>
        {shown.map((slice) => (
          <li key={slice.categoryId}>
            <Link
              href={recordsHref(slice.categoryId)}
              className={cn(CATEGORY_ROW, "rounded-control")}
            >
              <CategoryLine
                category={slice}
                biggest={biggest}
                share={shareText(BigInt(slice.total), BigInt(total))}
              />
            </Link>
          </li>
        ))}
      </ul>
      {folds ? (
        <Button
          variant="ghost"
          size="touch"
          className="text-accent w-full"
          aria-expanded={all}
          onClick={() => setAll((open) => !open)}
        >
          {all ? "Show fewer" : `Show all ${ranked.length}`}
        </Button>
      ) : null}
    </>
  );
}
