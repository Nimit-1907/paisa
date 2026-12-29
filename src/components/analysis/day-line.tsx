import Link from "next/link";

import { ChevronRight } from "@/components/icons";
import { Amount } from "@/components/shared/amount";

/**
 * The day or month in question and what it came to, over the calendar and
 * the bars: the biggest one until another is picked. Opens its records.
 */
export function DayLine({
  name,
  amount,
  kind,
  href,
}: {
  name: string;
  amount: bigint;
  kind: "income" | "expense";
  href: string;
}) {
  const verb = kind === "income" ? "received" : "spent";
  return (
    <Link
      href={href}
      className="rounded-control flex min-h-11 items-center justify-between gap-3 text-sm whitespace-nowrap"
    >
      <span className="min-w-0 truncate font-semibold">{name}</span>
      <span className="text-text-secondary flex shrink-0 items-center gap-1">
        {amount > 0n ? (
          <span>
            <span className="text-text font-semibold">
              <Amount value={amount} signDisplay="never" whole />
            </span>
            {/* The section is about this side already. */}
            <span className="max-[374px]:sr-only"> {verb}</span>
          </span>
        ) : (
          `Nothing ${verb}`
        )}
        <ChevronRight className="size-[18px]" aria-hidden="true" />
      </span>
    </Link>
  );
}
