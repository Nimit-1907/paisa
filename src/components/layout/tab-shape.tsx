"use client";

import Link from "next/link";

import { ChevronLeft } from "@/components/icons";
import { Handoff } from "@/components/layout/handoff";
import {
  BlocksShape,
  HeadingShape,
  HeroShape,
  RowsShape,
} from "@/components/layout/list-screen-skeleton";
import { PageHeader } from "@/components/layout/page-header";
import { PageShell } from "@/components/layout/page-shell";
import { TitleHeader } from "@/components/layout/title-header";
import {
  useMonthStart,
  useTimeZone,
  useWeekStart,
} from "@/components/profile-provider";
import { Button } from "@/components/ui/button";
import { cycleBounds, cycleDayNumber, cycleLabel, cycleOf } from "@/lib/cycle";
import { dateFormat } from "@/lib/date-format";
import { localToday } from "@/lib/dates";
import { parsePeriod, periodTitle, periodUnder } from "@/lib/period";

const MONTH = dateFormat({ timeZone: "UTC", month: "long" });

const SHAPED = ["/home", "/records", "/analysis"] as const;
type ShapedTab = (typeof SHAPED)[number];

/** A tab that has to ask for its figures, so it can be on its way. */
export const isShapedTab = (path: string): path is ShapedTab =>
  SHAPED.some((tab) => tab === path);

/** The choices behind the title come with the screen. */
const notYet = () => {};

/**
 * Home, Activity or Insights before its figures: the title it will have,
 * which the phone can work out, and `Handoff` under it.
 *
 * The widths are those of each page, or the shapes would not line up.
 */
export function TabShape({ tab }: { tab: ShapedTab }) {
  const startDay = useMonthStart();
  const weekStart = useWeekStart();
  const today = localToday(useTimeZone());
  const { year, month } = cycleOf(today, startDay);
  const name = MONTH.format(new Date(Date.UTC(year, month - 1, 1)));

  if (tab === "/home") {
    const left =
      cycleBounds(year, month, startDay).days -
      cycleDayNumber(today, startDay) +
      1;
    const before =
      month === 1
        ? `${year - 1}-12`
        : `${year}-${String(month - 1).padStart(2, "0")}`;
    return (
      <PageShell width="wide" className="lg:max-w-[1040px]">
        <PageHeader
          title={name}
          description={left === 1 ? "Last day" : `${left} days left`}
          actions={
            <Button variant="ghost" size="icon-touch" asChild>
              <Link href={`/home?m=${before}`} aria-label="Previous month">
                <ChevronLeft className="size-5" aria-hidden="true" />
              </Link>
            </Button>
          }
        />
        <Handoff path={tab}>
          <div className="space-y-2" aria-hidden="true">
            <div className="bg-hero rounded-card h-[236px]" />
            <BlocksShape className="rounded-card h-14" />
            <HeadingShape />
            <RowsShape rows={3} />
          </div>
        </Handoff>
      </PageShell>
    );
  }

  if (tab === "/records") {
    return (
      <PageShell className="lg:max-w-[1200px]">
        <header>
          <TitleHeader
            title={name}
            under={
              startDay === 1
                ? "Change month"
                : cycleLabel(year, month, startDay)
            }
            label={`Choose a month, ${name} ${year}`}
            onPress={notYet}
            steps={{ unit: "month", atLatest: true, step: notYet }}
          />
        </header>
        <Handoff path={tab}>
          <div className="space-y-2" aria-hidden="true">
            <BlocksShape count={3} className="h-16" />
            <BlocksShape className="rounded-card h-24" />
            <HeadingShape action />
            <RowsShape rows={6} />
          </div>
        </Handoff>
      </PageShell>
    );
  }

  const period = parsePeriod({}, today, { weekStart, startDay });
  return (
    <PageShell width="wide" className="lg:max-w-[1040px]">
      <header>
        <TitleHeader
          title={periodTitle(period, today)}
          under={periodUnder(period, today)}
          label={`Choose a period, ${periodTitle(period, today)}`}
          onPress={notYet}
          steps={{ unit: "period", atLatest: true, step: notYet }}
        />
      </header>
      <Handoff path={tab}>
        <div className="space-y-2" aria-hidden="true">
          <BlocksShape count={2} className="h-16" />
          <HeroShape />
          <HeadingShape />
          <RowsShape rows={5} />
        </div>
      </Handoff>
    </PageShell>
  );
}
