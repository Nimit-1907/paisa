"use client";

import Link from "next/link";

import { Amount } from "@/components/shared/amount";
import { DateTile } from "@/components/shared/date-tile";
import { EmptyNote } from "@/components/shared/empty-state";
import { ListRow } from "@/components/shared/list-row";
import { ListCard } from "@/components/shared/surface";
import { Button } from "@/components/ui/button";
import { type ComingUpItem, KIND_META } from "@/lib/investments";

/** Instalments and maturities, soonest first, each opening its investment. */
export function ComingUpList({ items }: { items: ComingUpItem[] }) {
  if (items.length === 0) {
    return <EmptyNote>Nothing due in the next 30 days.</EmptyNote>;
  }

  return (
    <ListCard>
      {items.map((item) => (
        <li
          key={`${item.investment.id}-${item.kind}`}
          className="flex items-center gap-3"
        >
          <div className="min-w-0 flex-1">
            <ListRow
              wrap
              wrapSubtitle
              href={`/investments/${item.investment.id}`}
              leading={<DateTile day={item.date} />}
              title={item.investment.name}
              subtitle={
                item.kind === "maturity" ? (
                  <span className="text-warning font-semibold">
                    {item.inDays < 0
                      ? "Matured"
                      : item.inDays === 0
                        ? "Matures today"
                        : `Matures in ${item.inDays} ${item.inDays === 1 ? "day" : "days"}`}
                  </span>
                ) : (
                  `${KIND_META[item.investment.kind].label} instalment, posts itself`
                )
              }
              trailing={
                item.amount !== null ? (
                  <Amount value={BigInt(item.amount)} />
                ) : null
              }
            />
          </div>
          {item.kind === "maturity" && item.inDays <= 0 ? (
            <Button asChild size="touch" variant="secondary">
              <Link href={`/investments/${item.investment.id}?payout=1`}>
                Payout
              </Link>
            </Button>
          ) : null}
        </li>
      ))}
    </ListCard>
  );
}
