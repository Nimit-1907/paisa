import { ChevronRight } from "@/components/icons";
import { Amount } from "@/components/shared/amount";
import { Tile } from "@/components/shared/tile";
import type { CategorySlice } from "@/lib/queries/analysis";
import { cn } from "@/lib/utils";

/** What the row it fills looks like, link or button. */
export const CATEGORY_ROW =
  "flex min-h-14 w-full items-center gap-3 py-2 text-left";

/** A category, its amount, and how it compares with the largest one. */
export function CategoryLine({
  category,
  biggest,
  share,
  expanded = false,
  still = true,
}: {
  category: Pick<CategorySlice, "name" | "icon" | "tint" | "total">;
  biggest: bigint;
  /** "45%" of everything, where the screen says it. */
  share?: string;
  /** The chevron points at what opened under the row. */
  expanded?: boolean;
  /** Off in a replay: nothing to open, and the bar is moved for it. */
  still?: boolean;
}) {
  const amount = BigInt(category.total);
  const width = biggest > 0n ? Number((amount * 1000n) / biggest) / 10 : 0;
  return (
    <>
      <Tile tinted tint={category.tint} icon={category.icon} />
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2.5 font-semibold">
          <span className="min-w-0 flex-1 truncate">{category.name}</span>
          {share ? (
            <span className="text-text-secondary shrink-0 text-sm font-medium tabular-nums">
              {share}
            </span>
          ) : null}
          <span className="shrink-0">
            <Amount value={amount} signDisplay="never" whole />
          </span>
        </span>
        <span
          aria-hidden="true"
          className="bg-surface-muted mt-2 block h-1 overflow-hidden rounded-full"
        >
          <span
            className={cn(
              "bg-accent block h-full rounded-full",
              still &&
                "transition-[width] duration-500 motion-reduce:transition-none",
            )}
            style={{ width: `${width}%` }}
          />
        </span>
      </span>
      {still ? (
        <ChevronRight
          className={cn(
            "text-text-secondary size-[18px] shrink-0 transition-transform duration-200 motion-reduce:transition-none",
            expanded && "rotate-90",
          )}
          aria-hidden="true"
        />
      ) : null}
    </>
  );
}
