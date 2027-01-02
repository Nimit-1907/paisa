import * as React from "react";

import { FoldRow } from "@/components/shared/fold-row";
import { CARD } from "@/components/shared/surface";
import { dateFormat } from "@/lib/date-format";
import { railDate } from "@/lib/ledger";
import { cn } from "@/lib/utils";

const MONTH = dateFormat({ timeZone: "UTC", month: "long", year: "numeric" });

/** The month over its days, in a ledger that runs across several. */
export function MonthHeading({ day }: { day: string }) {
  return (
    <h2 className="px-1 pt-5 pb-2 text-base font-semibold">
      {MONTH.format(new Date(`${day.slice(0, 7)}-01T00:00:00Z`))}
    </h2>
  );
}

/**
 * A day of a ledger, the khata's layout: the date in a margin on the left,
 * everything from that day beside it. The date stays in view for as long as
 * its day does, and the card folds away with the last of its rows.
 */
export function DayCard({
  day,
  today,
  label,
  ids,
  children,
}: {
  /** `yyyy-mm-dd`. */
  day: string;
  today: string;
  label: string;
  /** Every row on it. */
  ids: string[];
  /** Its rows, `li`s. */
  children: React.ReactNode;
}) {
  const rail = railDate(day);
  const now = day === today;
  return (
    <FoldRow
      as="section"
      ids={ids}
      data-day={day}
      aria-label={label}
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
      <ul className="divide-hairline min-w-0 divide-y">{children}</ul>
    </FoldRow>
  );
}
