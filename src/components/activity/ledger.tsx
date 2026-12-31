"use client";

import * as React from "react";

import { CARD } from "@/components/shared/surface";
import { FoldRow } from "@/components/shared/fold-row";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { dateFormat } from "@/lib/date-format";
import { railDate } from "@/lib/ledger";
import type { TransactionRow } from "@/lib/queries/transactions";
import type { DayGroup } from "@/lib/record-list";
import { cn } from "@/lib/utils";

const MONTH = dateFormat({ timeZone: "UTC", month: "long", year: "numeric" });

/**
 * The records as a ledger, the khata's layout, a card a day: the date in a margin on the
 * left, everything from that day beside it. The date stays in view for as
 * long as its day does.
 */
export function Ledger({
  days,
  today,
  months,
  dimmed,
  children,
}: {
  days: DayGroup[];
  today: string;
  /** Say which month each part is, for a range that runs across several. */
  months: boolean;
  /** Another list is on its way. */
  dimmed: boolean;
  children: (record: TransactionRow) => React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "transition-opacity duration-150 motion-reduce:transition-none",
        dimmed && "opacity-60",
      )}
    >
      {days.map((day, index) => {
        const rail = railDate(day.key);
        const now = day.key === today;
        const newMonth =
          months && days[index - 1]?.key.slice(0, 7) !== day.key.slice(0, 7);
        return (
          <React.Fragment key={day.key}>
            {newMonth ? (
              <h2 className="px-1 pt-5 pb-2 text-base font-semibold">
                {MONTH.format(new Date(`${day.key.slice(0, 7)}-01T00:00:00Z`))}
              </h2>
            ) : null}
            <FoldRow
              as="section"
              ids={day.rows.map((record) => record.id)}
              data-day={day.key}
              aria-label={day.label}
              className={cn(
                CARD,
                "row-edges-dated mb-2 grid grid-cols-[44px_minmax(0,1fr)] pr-4 pl-1",
              )}
            >
              <h2
                className={cn(
                  "sticky top-[calc(env(safe-area-inset-top)+var(--strip,0px))] min-h-14 self-start pt-2 pr-3 text-center leading-[1.1]",
                  now && "text-accent",
                )}
              >
                <span className="block text-xl leading-[1.1] font-semibold tracking-[-0.02em] tabular-nums">
                  {rail.date}
                </span>{" "}
                <span
                  className={cn(
                    "mt-0.5 block text-sm leading-[1.1] font-medium",
                    !now && "text-text-secondary",
                  )}
                >
                  {rail.weekday}
                </span>
              </h2>
              <ul className="divide-hairline min-w-0 divide-y">
                {day.rows.map((record) => (
                  <FoldRow key={record.id} ids={record.id}>
                    {children(record)}
                  </FoldRow>
                ))}
              </ul>
            </FoldRow>
          </React.Fragment>
        );
      })}
    </div>
  );
}

/** Loads the next page when the end of the list comes near. */
export function LoadMore({
  onVisible,
  failed,
}: {
  onVisible: () => void;
  failed: boolean;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const handler = React.useRef(onVisible);
  handler.current = onVisible;

  React.useEffect(() => {
    const node = ref.current;
    if (!node || failed) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) handler.current();
      },
      // Before it is on screen, so the list rarely shows this at all.
      { rootMargin: "320px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [failed]);

  if (failed) {
    return (
      <div className="flex items-center justify-between gap-3 py-4">
        <p role="alert" className="text-text-secondary">
          The rest did not load.
        </p>
        <Button variant="outline" size="touch" onClick={onVisible}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div ref={ref} role="status" className="space-y-2 py-2">
      <Skeleton className="rounded-control h-14" />
      <Skeleton className="rounded-control h-14" />
      <span className="sr-only">Loading more records</span>
    </div>
  );
}
