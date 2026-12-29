import Link from "next/link";

import { ChevronRight } from "@/components/icons";
import { Amount } from "@/components/shared/amount";
import type { TagTotal } from "@/lib/queries/analysis";

/**
 * What each tag came to over the period: a trip, a project, a wedding,
 * added up across every category it touched. Each row opens Activity on
 * those records and those dates.
 */
export function TagTotals({
  tags,
  kind,
  recordsHref,
}: {
  /** The ones with anything on this side. */
  tags: TagTotal[];
  kind: "income" | "expense";
  recordsHref: (tag: string) => string;
}) {
  return (
    <ul className="divide-hairline divide-y">
      {tags.map((tag) => {
        const records =
          kind === "income" ? tag.incomeRecords : tag.expenseRecords;
        return (
          <li key={tag.id}>
            <Link
              href={recordsHref(tag.name)}
              className="rounded-control flex min-h-14 items-center gap-3 py-2"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">
                  #{tag.name}
                </span>
                <span className="text-text-secondary block text-sm">
                  {records === 1 ? "1 record" : `${records} records`}
                </span>
              </span>
              <span className="shrink-0 font-semibold">
                <Amount value={BigInt(tag[kind])} signDisplay="never" whole />
              </span>
              <ChevronRight
                className="text-text-secondary size-[18px] shrink-0"
                aria-hidden="true"
              />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
