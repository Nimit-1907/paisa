import Link from "next/link";

import { ChevronRight, Tag } from "@/components/icons";

import { Amount } from "@/components/shared/amount";
import { SectionHeader } from "@/components/shared/section-header";
import { ListCard } from "@/components/shared/surface";
import type { TagTotal } from "@/lib/queries/analysis";
import { cn } from "@/lib/utils";

/**
 * What each tag came to over the period: a trip, a project, a wedding,
 * added up across every category it touched. Each row opens Records on
 * those records and those dates.
 */
export function TagTotals({
  tags,
  kind,
  recordsHref,
  className,
}: {
  tags: TagTotal[];
  kind: "income" | "expense";
  recordsHref: (tag: string) => string;
  className?: string;
}) {
  const shown = tags.filter(
    (tag) => BigInt(kind === "income" ? tag.income : tag.expense) > 0n,
  );
  if (shown.length === 0) return null;

  return (
    <section aria-label="Tags" className={cn("space-y-1.5", className)}>
      <SectionHeader className="px-1" title="Tags" count={shown.length} />
      <ListCard>
        {shown.map((tag) => (
          <li key={tag.id}>
            <Link
              href={recordsHref(tag.name)}
              className="hoverable:bg-surface-muted flex min-h-14 items-center gap-3 px-3 py-2"
            >
              <Tag
                className="text-text-secondary size-4 shrink-0"
                aria-hidden="true"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">
                  #{tag.name}
                </span>
                <span className="text-text-secondary block text-xs">
                  {recordCount(
                    kind === "income" ? tag.incomeRecords : tag.expenseRecords,
                  )}
                </span>
              </span>
              <span
                className={cn(
                  "amount shrink-0 text-sm font-semibold",
                  kind === "income" && "text-income",
                )}
              >
                <Amount
                  value={BigInt(kind === "income" ? tag.income : tag.expense)}
                  signDisplay="never"
                />
              </span>
              <ChevronRight
                className="text-text-secondary size-4 shrink-0"
                aria-hidden="true"
              />
            </Link>
          </li>
        ))}
      </ListCard>
    </section>
  );
}

function recordCount(count: number): string {
  return count === 1 ? "1 record" : `${count} records`;
}
