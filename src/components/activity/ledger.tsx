"use client";

import * as React from "react";

import { DayCard, MonthHeading } from "@/components/shared/day-card";
import { FoldRow } from "@/components/shared/fold-row";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { TransactionRow } from "@/lib/queries/transactions";
import type { DayGroup } from "@/lib/record-list";
import { cn } from "@/lib/utils";

/**
 * The records as a ledger, a `DayCard` a day.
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
        const newMonth =
          months && days[index - 1]?.key.slice(0, 7) !== day.key.slice(0, 7);
        return (
          <React.Fragment key={day.key}>
            {newMonth ? <MonthHeading day={day.key} /> : null}
            <DayCard
              day={day.key}
              today={today}
              label={day.label}
              ids={day.rows.map((record) => record.id)}
            >
              {day.rows.map((record) => (
                <FoldRow key={record.id} ids={record.id}>
                  {children(record)}
                </FoldRow>
              ))}
            </DayCard>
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
