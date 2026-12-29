import { localToInstant, monthRange } from "@/lib/dates";
import { dateFormat } from "@/lib/date-format";

/**
 * Which records the Records screen is showing: one month, or a range.
 *
 * A From or To date on the filters turns the screen into range mode, where
 * the dates decide the window and the month switcher steps aside. Without
 * them it is the month on screen. Either end of a range may be open:
 * "since 1 September" has no end, "until 28 December" no start.
 */
export type RecordsWindow = {
  mode: "month" | "range";
  /** Inclusive, as an instant. Null when the range has no start. */
  startsAt: string | null;
  /** Exclusive, as an instant. Null when the range has no end. */
  endsAt: string | null;
};

/** The day after a `yyyy-mm-dd`, as a `yyyy-mm-dd`. */
export function nextCalendarDay(day: string): string {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year!, month! - 1, date! + 1))
    .toISOString()
    .slice(0, 10);
}

/** Local midnight at the start of a `yyyy-mm-dd`, as an instant. */
export function dayStart(day: string, timeZone: string): string | null {
  return localToInstant(`${day}T00:00`, timeZone)?.toISOString() ?? null;
}

export function recordsWindow({
  year,
  month,
  timeZone,
  from,
  to,
  startDay = 1,
}: {
  year: number;
  month: number;
  timeZone: string;
  from?: string;
  to?: string;
  /** The day a month starts on; 1 is the calendar month. */
  startDay?: number;
}): RecordsWindow {
  if (from || to) {
    return {
      mode: "range",
      startsAt: from ? dayStart(from, timeZone) : null,
      // Inclusive of the chosen day: everything before the *next day's*
      // local midnight. Adding 24 hours to an instant instead would land an
      // hour out on a daylight-saving day, which is 23 or 25 hours long.
      endsAt: to ? dayStart(nextCalendarDay(to), timeZone) : null,
    };
  }

  const range = monthRange(year, month, timeZone, startDay);
  return { mode: "month", startsAt: range.startsAt, endsAt: range.endsAt };
}

const DAY_MONTH = dateFormat({
  timeZone: "UTC",
  day: "numeric",
  month: "short",
});
const DAY_MONTH_YEAR = dateFormat({
  timeZone: "UTC",
  day: "numeric",
  month: "short",
  year: "numeric",
});

function day(value: string, withYear: boolean): string {
  const date = new Date(`${value}T00:00:00Z`);
  return (withYear ? DAY_MONTH_YEAR : DAY_MONTH).format(date);
}

/**
 * The range as the chip says it: "1 Sep to 28 Dec", "27 Dec",
 * "Since 1 Sep", "Until 28 Dec". The year appears only when it is not this
 * one, or the two ends are in different years.
 */
export function rangeLabel(
  from: string | undefined,
  to: string | undefined,
  today: string,
): string {
  const thisYear = today.slice(0, 4);
  const crossesYears = Boolean(
    from && to && from.slice(0, 4) !== to.slice(0, 4),
  );
  const showYear = (value: string) =>
    crossesYears || value.slice(0, 4) !== thisYear;

  if (from && to) {
    if (from === to) return day(from, showYear(from));
    return `${day(from, showYear(from))} to ${day(to, showYear(to))}`;
  }
  if (from) return `Since ${day(from, showYear(from))}`;
  if (to) return `Until ${day(to, showYear(to))}`;
  return "";
}
