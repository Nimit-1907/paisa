"use client";

import * as React from "react";

import { MonthSheet } from "@/components/activity/month-sheet";
import { MonthSwipe } from "@/components/layout/month-swipe";
import { TitleHeader } from "@/components/layout/title-header";
import { BackLayers } from "@/hooks/use-back-layer";
import {
  type MonthBounds,
  useMonthKeys,
  useMonthNav,
} from "@/hooks/use-month-nav";
import { cycleLabel, DEFAULT_START_DAY } from "@/lib/cycle";
import { dateFormat } from "@/lib/date-format";

const MONTH = dateFormat({ timeZone: "UTC", month: "long" });

/** The screen's name, and under it the month, which a tap changes. */
export function BudgetsHeader(bounds: MonthBounds) {
  const { year, month, maxYear, startDay = DEFAULT_START_DAY } = bounds;
  const [choosing, setChoosing] = React.useState(false);
  const nav = useMonthNav(bounds);
  useMonthKeys(nav);

  const name = MONTH.format(new Date(Date.UTC(year, month - 1, 1)));
  const under =
    startDay !== DEFAULT_START_DAY
      ? cycleLabel(year, month, startDay)
      : year === maxYear
        ? name
        : `${name} ${year}`;

  return (
    // The phone's Back closes the sheet, not the page.
    <BackLayers.Provider value={true}>
      <header>
        <MonthSwipe {...bounds}>
          <TitleHeader
            title="Budgets"
            under={under}
            label={`${under}. Choose a month, ${name} ${year}`}
            onPress={() => setChoosing(true)}
            steps={{ unit: "month", atLatest: nav.isCurrent, step: nav.step }}
          />
        </MonthSwipe>
        <MonthSheet
          open={choosing}
          onOpenChange={setChoosing}
          bounds={bounds}
          onPick={nav.go}
        />
      </header>
    </BackLayers.Provider>
  );
}
