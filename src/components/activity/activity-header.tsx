"use client";

import * as React from "react";

import { MonthSheet } from "@/components/activity/month-sheet";
import { MonthSwipe } from "@/components/layout/month-swipe";
import { TitleHeader } from "@/components/layout/title-header";
import type { MonthBounds } from "@/hooks/use-month-nav";
import { cycleBounds } from "@/lib/cycle";
import { dateFormat } from "@/lib/date-format";

const SHORT = dateFormat({ timeZone: "UTC", day: "numeric", month: "short" });

/** "20 Dec to 19 Jan", for a month that starts on payday. */
function cycleLabel(year: number, month: number, startDay: number): string {
  const { startsOn, endsOn } = cycleBounds(year, month, startDay);
  const day = (on: string) => SHORT.format(new Date(`${on}T00:00:00Z`));
  return `${day(startsOn)} to ${day(endsOn)}`;
}

/**
 * The month is the title, as on Home, and tapping it chooses another.
 *
 * While the filters' dates show a range the title is the range, and the line
 * under it goes back to the month instead: the arrows would step something
 * that is not on screen.
 */
export function ActivityHeader({
  name,
  bounds,
  range,
  nav,
  onClearRange,
  onSearch,
}: {
  /** "December". */
  name: string;
  bounds: MonthBounds;
  range: { label: string } | null;
  nav: {
    go: (year: number, month: number) => void;
    step: (delta: number) => void;
    isCurrent: boolean;
  };
  onClearRange: () => void;
  onSearch: () => void;
}) {
  const [choosing, setChoosing] = React.useState(false);
  const { year, month, maxYear, startDay = 1 } = bounds;

  const under = range
    ? `Show ${name}`
    : startDay !== 1
      ? cycleLabel(year, month, startDay)
      : year !== maxYear
        ? String(year)
        : "Change month";

  const head = (
    <TitleHeader
      title={range ? range.label : name}
      under={under}
      label={
        range
          ? `${under}. Clear ${range.label}`
          : `${under}. Choose a month, ${name} ${year}`
      }
      clears={range !== null}
      onPress={range ? onClearRange : () => setChoosing(true)}
      steps={
        range
          ? null
          : { unit: "month", atLatest: nav.isCurrent, step: nav.step }
      }
      onSearch={onSearch}
    />
  );

  return (
    <header>
      {range ? head : <MonthSwipe {...bounds}>{head}</MonthSwipe>}
      <MonthSheet
        open={choosing}
        onOpenChange={setChoosing}
        bounds={bounds}
        onPick={nav.go}
      />
    </header>
  );
}
