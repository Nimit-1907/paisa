"use client";

import * as React from "react";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { PeriodSheet } from "@/components/analysis/period-sheet";
import { TitleHeader } from "@/components/layout/title-header";
import { BackLayers } from "@/hooks/use-back-layer";
import {
  type CalendarPrefs,
  type Period,
  periodParams,
  periodTitle,
  periodUnder,
  shiftPeriod,
} from "@/lib/period";

/**
 * The period is the title, as the month is on Home and Activity. It lives in
 * the URL, so a view can be shared or reloaded.
 */
export function PeriodHeader({
  period,
  today,
  firstDay,
  calendar,
}: {
  period: Period;
  /** Today where the user is, `yyyy-mm-dd`. */
  today: string;
  /** The day of the earliest record, or null while there is none. */
  firstDay: string | null;
  /** Week and month starts, as the user counts them. */
  calendar: CalendarPrefs;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [choosing, setChoosing] = React.useState(false);

  function go(next: Period) {
    const search = new URLSearchParams(params.toString());
    // The period owns these four and nothing else, so a stale `from` cannot
    // survive a switch back to a month.
    for (const key of ["p", "d", "from", "to"]) search.delete(key);
    for (const [key, value] of Object.entries(periodParams(next))) {
      search.set(key, value);
    }
    // replace, not push: stepping through weeks should not fill the back
    // stack with every week visited on the way.
    router.replace(`${pathname}?${search.toString()}`);
  }

  const title = periodTitle(period, today);
  const under = periodUnder(period, today);

  return (
    // The phone's Back closes the sheet, then a date panel's own, not the page.
    <BackLayers.Provider value={true}>
      <header>
        <TitleHeader
          title={title}
          under={under}
          label={`${under}. Choose a period, ${title}`}
          onPress={() => setChoosing(true)}
          steps={{
            unit: "period",
            atLatest: shiftPeriod(period, 1, calendar).from > today,
            step(delta) {
              const next = shiftPeriod(period, delta, calendar);
              // A double tap before the route has changed would otherwise walk
              // into a period that has not happened yet.
              if (next.from <= today) go(next);
            },
          }}
        />
        <PeriodSheet
          open={choosing}
          onOpenChange={setChoosing}
          period={period}
          today={today}
          firstDay={firstDay}
          calendar={calendar}
          onPick={go}
        />
      </header>
    </BackLayers.Provider>
  );
}
