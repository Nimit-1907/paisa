"use client";

import * as React from "react";

import { ChevronDown, ChevronLeft, ChevronRight, X } from "@/components/icons";
import { MonthSheet } from "@/components/activity/month-sheet";
import { HeaderProfile, HeaderSearch } from "@/components/layout/header-chrome";
import { MonthSwipe } from "@/components/layout/month-swipe";
import { Button } from "@/components/ui/button";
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
    <div className="pt-safe">
      <div className="flex min-h-16 items-center justify-between gap-1 py-2 lg:pt-5">
        <div className="relative min-w-0 flex-1 pb-5">
          <h1 className="truncate text-[28px] leading-[1.1] font-extrabold tracking-[-0.02em] max-[374px]:text-2xl max-[374px]:leading-[31px]">
            {range ? range.label : name}
          </h1>
          {/* Over the title as well, so the whole block is the target. */}
          <button
            type="button"
            onClick={range ? onClearRange : () => setChoosing(true)}
            aria-label={
              range
                ? `${under}. Clear ${range.label}`
                : `${under}. Choose a month, ${name} ${year}`
            }
            className="text-text-secondary rounded-control absolute inset-0 flex items-end gap-1 text-left text-sm leading-5"
          >
            {under}
            {range ? (
              <X className="mb-[3px] size-3.5 shrink-0" aria-hidden="true" />
            ) : (
              <ChevronDown
                className="mb-[3px] size-3.5 shrink-0"
                aria-hidden="true"
              />
            )}
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {range ? null : (
            <div className="flex">
              <Button
                variant="ghost"
                size="icon-touch"
                aria-label="Previous month"
                onClick={() => nav.step(-1)}
              >
                <ChevronLeft className="size-5" aria-hidden="true" />
              </Button>
              {nav.isCurrent ? null : (
                <Button
                  variant="ghost"
                  size="icon-touch"
                  aria-label="Next month"
                  onClick={() => nav.step(1)}
                >
                  <ChevronRight className="size-5" aria-hidden="true" />
                </Button>
              )}
            </div>
          )}
          <HeaderSearch onSearch={onSearch} />
          <HeaderProfile />
        </div>
      </div>
    </div>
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
