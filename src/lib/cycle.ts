/**
 * A month as the user counts it: from their start day (payday) to the day
 * before it a month later, named by the month it starts in. With a start
 * day of 1 this is the calendar month, exactly.
 *
 * Mirrors month_bounds() and cycle_of() in the database
 * (20261229110000_payday_month.sql); the two must agree, and
 * cycle.test.ts holds the same dates as payday-month.test.sql.
 */

import { dateFormat } from "@/lib/date-format";
import { dayDifference } from "@/lib/recurrence";

const SHORT = dateFormat({ timeZone: "UTC", day: "numeric", month: "short" });

/** "31 Dec", from a local `yyyy-mm-dd`. */
export function shortDay(on: string): string {
  return SHORT.format(new Date(`${on}T00:00:00Z`));
}

/** The day a month starts on when the profile does not say: the 1st. */
export const DEFAULT_START_DAY = 1;

function iso(year: number, month: number, day: number): string {
  // Date.UTC normalises an overflowing month or day.
  return new Date(Date.UTC(year, month - 1, day)).toISOString().slice(0, 10);
}

/**
 * Where the named month starts and ends, as local `yyyy-mm-dd`, and how many
 * days it has. December with a start day of 20 is 20 Dec to 19 Jan.
 */
export function cycleBounds(
  year: number,
  month: number,
  startDay: number = DEFAULT_START_DAY,
): { startsOn: string; endsOn: string; days: number } {
  const startsOn = iso(year, month, startDay);
  const next = iso(year, month + 1, startDay);
  const endsOn = iso(year, month + 1, startDay - 1);
  const days = dayDifference(startsOn, next);
  return { startsOn, endsOn, days };
}

/** The named month a local day belongs to. */
export function cycleOf(
  day: string,
  startDay: number = DEFAULT_START_DAY,
): { year: number; month: number } {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  if (Number(day.slice(8, 10)) >= startDay) return { year, month };
  return month === 1
    ? { year: year - 1, month: 12 }
    : { year, month: month - 1 };
}

/** Which day of its month a local day is, counting the first as 1. */
export function cycleDayNumber(
  day: string,
  startDay: number = DEFAULT_START_DAY,
): number {
  const { year, month } = cycleOf(day, startDay);
  const { startsOn } = cycleBounds(year, month, startDay);
  return dayDifference(startsOn, day) + 1;
}

/** "20 Dec to 19 Jan", for a month that starts on payday. */
export function cycleLabel(
  year: number,
  month: number,
  startDay: number,
): string {
  const { startsOn, endsOn } = cycleBounds(year, month, startDay);
  return `${shortDay(startsOn)} to ${shortDay(endsOn)}`;
}
