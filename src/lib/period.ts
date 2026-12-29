import {
  addDays,
  dayDifference,
  daysInMonth,
  weekdayOf,
} from "@/lib/recurrence";
import { cycleBounds, cycleOf } from "@/lib/cycle";

/**
 * The window Analysis is looking at.
 *
 * A period is two local calendar days, inclusive of both, plus enough about
 * where it came from to step it and to name it. Everything here is pure
 * `yyyy-mm-dd` string arithmetic, which instant a day starts at is
 * lib/dates.ts's business, and the RPCs do that conversion themselves.
 */

export const PERIOD_KINDS = ["week", "month", "year", "custom"] as const;
export type PeriodKind = (typeof PERIOD_KINDS)[number];

export type Period = {
  kind: PeriodKind;
  /** Inclusive, `yyyy-mm-dd`. */
  from: string;
  /** Inclusive, `yyyy-mm-dd`. */
  to: string;
};

export const PERIOD_LABELS: Record<PeriodKind, string> = {
  week: "Week",
  month: "Month",
  year: "Year",
  custom: "Range",
};

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** How far back the period picker lists weeks and years. */
const WEEKS_LISTED = 6;
const YEARS_LISTED = 10;

/**
 * How many weeks or years the picker lists: every year with records, and
 * last year at least. The sheet and the server count alike, so the list
 * does not change length, and move, when its figures arrive.
 */
export function listedCount(
  kind: "week" | "year",
  today: string,
  /** The day of the earliest record, or null while there is none. */
  firstDay: string | null,
): number {
  if (kind === "week") return WEEKS_LISTED;
  const years = parts(today).year - parts(firstDay ?? today).year + 1;
  return Math.min(YEARS_LISTED, Math.max(2, years));
}

/**
 * How long a custom range may be.
 *
 * Five years of records is already more than a chart can say anything about,
 * and the database refuses more than ten. The sheet checks against this too,
 * so a range is never accepted by the form and then quietly changed.
 */
export const MAX_RANGE_DAYS = 366 * 5;

/**
 * A `yyyy-mm-dd` that is also a real date.
 *
 * The shape alone is not enough: `?d=2026-13-45` matches the pattern and then
 * produces a month that does not exist, which reaches the query as
 * "2026-13-01" and fails there instead of here.
 */
function isValidDay(value: string | undefined): value is string {
  if (!value || !DAY.test(value)) return false;

  const { year, month, date } = parts(value);
  return (
    month >= 1 && month <= 12 && date >= 1 && date <= daysInMonth(year, month)
  );
}

function parts(day: string) {
  return {
    year: Number(day.slice(0, 4)),
    month: Number(day.slice(5, 7)),
    date: Number(day.slice(8, 10)),
  };
}

const firstOfMonth = (year: number, month: number) =>
  `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-01`;

const lastOfMonth = (year: number, month: number) =>
  `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(
    daysInMonth(year, month),
  ).padStart(2, "0")}`;

/**
 * How the user's calendar is cut: the day a week starts on (0 = Sunday) and
 * the day a month starts on (payday; 1 is the calendar month). A bare number
 * is a week start with calendar months, which is what every caller passed
 * before months could start on payday.
 */
export type CalendarPrefs = number | { weekStart: number; startDay?: number };

export function prefsOf(prefs: CalendarPrefs): {
  weekStart: number;
  startDay: number;
} {
  return typeof prefs === "number"
    ? { weekStart: prefs, startDay: 1 }
    : { weekStart: prefs.weekStart, startDay: prefs.startDay ?? 1 };
}

/**
 * The period of `kind` containing `anchor`.
 *
 * `weekStart` is 0–6 with 0 = Sunday, the same shape `profiles.week_start`
 * and date-fns both use, so a week runs Monday–Sunday for most of the world
 * and Sunday–Saturday where that is the convention.
 */
export function periodContaining(
  kind: Exclude<PeriodKind, "custom">,
  anchor: string,
  prefs: CalendarPrefs = 1,
): Period {
  const { year } = parts(anchor);
  const { weekStart, startDay } = prefsOf(prefs);

  switch (kind) {
    case "week": {
      const offset = (weekdayOf(anchor) - weekStart + 7) % 7;
      const from = addDays(anchor, -offset);
      return { kind, from, to: addDays(from, 6) };
    }
    case "month": {
      // The month as the user counts it: from their start day.
      const named = cycleOf(anchor, startDay);
      const bounds = cycleBounds(named.year, named.month, startDay);
      return { kind, from: bounds.startsOn, to: bounds.endsOn };
    }
    case "year":
      return {
        kind,
        from: `${String(year).padStart(4, "0")}-01-01`,
        to: `${String(year).padStart(4, "0")}-12-31`,
      };
  }
}

/**
 * The same period moved `delta` steps.
 *
 * A custom range moves by its own length, so stepping back from "10–24 Nov"
 * lands on "27 Oct – 9 Nov" rather than on some other fortnight.
 */
export function shiftPeriod(
  period: Period,
  delta: number,
  prefs: CalendarPrefs = 1,
): Period {
  const { startDay } = prefsOf(prefs);
  if (delta === 0) return period;

  switch (period.kind) {
    case "week":
      return periodContaining("week", addDays(period.from, 7 * delta), prefs);
    case "month": {
      // A month period starts on its own start day, so its from-date names
      // the month; the one `delta` away starts on that month's start day.
      const { year, month } = parts(period.from);
      const total = year * 12 + (month - 1) + delta;
      const target = cycleBounds(
        Math.floor(total / 12),
        (((total % 12) + 12) % 12) + 1,
        startDay,
      );
      return periodContaining("month", target.startsOn, prefs);
    }
    case "year": {
      const { year } = parts(period.from);
      return periodContaining("year", `${year + delta}-01-01`, prefs);
    }
    case "custom": {
      const span = dayDifference(period.from, period.to) + 1;
      return {
        kind: "custom",
        from: addDays(period.from, span * delta),
        to: addDays(period.to, span * delta),
      };
    }
  }
}

/**
 * The period immediately before this one, for "change vs previous".
 *
 * Comparing a part-month against a whole one would make every month look like
 * a saving until the 28th, so this is only ever used with the caller knowing
 * what it is comparing.
 */
export function previousPeriod(period: Period, prefs: CalendarPrefs): Period {
  return shiftPeriod(period, -1, prefs);
}

/**
 * The period to compare with: the one before, cut to as many days as have
 * passed of this one.
 *
 * On 18 November, the month so far is 18 days. Set against all 31 of
 * October it always looks like a saving, so it is set against 1–18 October.
 * A period that is over, or has not begun, compares with the whole of the
 * one before.
 */
export function comparablePeriod(
  period: Period,
  today: string,
  /** Required: a week that starts on Sunday has a different week before it. */
  prefs: CalendarPrefs,
): Period {
  const before = previousPeriod(period, prefs);
  if (!periodContains(period, today)) return before;

  const to = addDays(before.from, dayDifference(period.from, today));
  return {
    kind: "custom",
    from: before.from,
    to: to < before.to ? to : before.to,
  };
}

/**
 * Days or months on the x-axis.
 *
 * A year of daily bars at 360px is 365 slivers; a fortnight of monthly bars
 * is one. The cut is at about a quarter, past which days stop being legible
 * and months start being informative.
 */
export function bucketFor(period: Period): "day" | "month" {
  if (period.kind === "year") return "month";
  if (period.kind === "month" || period.kind === "week") return "day";
  return dayDifference(period.from, period.to) > 92 ? "month" : "day";
}

/** How many days the period covers, both ends included. */
export function periodLength(period: Period): number {
  return dayDifference(period.from, period.to) + 1;
}

/** Whether `day` falls inside the period. */
export function periodContains(period: Period, day: string): boolean {
  return day >= period.from && day <= period.to;
}

/**
 * Reads a period off the URL, falling back to the month the user is in.
 *
 * Everything is checked rather than trusted: the parameters come from the
 * address bar, and a range of several centuries is not worth a query.
 */
export function parsePeriod(
  params: {
    p?: string;
    d?: string;
    from?: string;
    to?: string;
  },
  today: string,
  prefs: CalendarPrefs = 1,
): Period {
  const kind = (PERIOD_KINDS as readonly string[]).includes(params.p ?? "")
    ? (params.p as PeriodKind)
    : "month";

  if (kind === "custom") {
    const from = isValidDay(params.from) ? params.from : null;
    const to = isValidDay(params.to) ? params.to : null;

    if (from && to && from <= to && dayDifference(from, to) <= MAX_RANGE_DAYS) {
      return { kind: "custom", from, to };
    }

    return periodContaining("month", today, prefs);
  }

  const anchor = isValidDay(params.d) ? params.d : today;

  // A period that has not started yet has nothing in it; the arrows clamp to
  // the one containing today for the same reason.
  const period = periodContaining(kind, anchor, prefs);
  return period.from > today ? periodContaining(kind, today, prefs) : period;
}

/** The URL parameters that describe a period. */
export function periodParams(period: Period): Record<string, string> {
  return period.kind === "custom"
    ? { p: "custom", from: period.from, to: period.to }
    : { p: period.kind, d: period.from };
}

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const FULL_MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** "21 to 27 Dec", or "28 Dec to 3 Jan". The year is left to the line under it. */
function daysInWords(period: Pick<Period, "from" | "to">): string {
  const from = parts(period.from);
  const to = parts(period.to);
  const end = `${to.date} ${MONTHS[to.month - 1]}`;

  if (period.from === period.to) return end;
  return from.year === to.year && from.month === to.month
    ? `${from.date} to ${end}`
    : `${from.date} ${MONTHS[from.month - 1]} to ${end}`;
}

/**
 * The period as a screen's title: "December", "21 to 27 Dec", "2026". A
 * month of another year carries it: "December 2025".
 */
export function periodTitle(period: Period, today: string): string {
  const from = parts(period.from);
  if (period.kind === "year") return String(from.year);
  if (period.kind !== "month") return daysInWords(period);

  const month = FULL_MONTHS[from.month - 1]!;
  return from.year === parts(today).year ? month : `${month} ${from.year}`;
}

/** The line under that title: what it left out, or else what a tap does. */
export function periodUnder(period: Period, today: string): string {
  const from = parts(period.from);

  // A month that starts on payday is two half months.
  if (period.kind === "month" && from.date !== 1) return daysInWords(period);
  const dated = period.kind === "week" || period.kind === "custom";
  if (!dated || from.year === parts(today).year) return "Change period";

  const end = parts(period.to).year;
  return from.year === end ? String(end) : `${from.year} to ${end}`;
}

/**
 * What a figure is compared with, in the middle of a sentence: "1 to 18
 * Oct", "October", "2025". The year only when it is another one.
 */
export function comparedPeriod(period: Period, today: string): string {
  const { year, month, date } = parts(period.from);
  if (period.kind === "year") return String(year);

  const end = parts(period.to);
  if (year !== end.year) {
    return `${date} ${MONTHS[month - 1]} ${year} to ${end.date} ${MONTHS[end.month - 1]} ${end.year}`;
  }

  const name =
    period.kind === "month" && date === 1
      ? FULL_MONTHS[month - 1]!
      : daysInWords(period);
  return year === parts(today).year ? name : `${name} ${year}`;
}

/**
 * Whether a bucket is only partly inside the period.
 *
 * A custom range starting mid-October gives a month bucket labelled
 * "October" that actually holds the 15th onwards, and a bar that claims to be
 * a whole month when it is half of one is a quiet lie.
 */
export function bucketIsPartial(
  period: Period,
  day: string,
  bucket: "day" | "month",
): boolean {
  if (bucket === "day") return false;

  const { year, month } = parts(day);
  const start = firstOfMonth(year, month);
  const end = lastOfMonth(year, month);

  return start < period.from || end > period.to;
}

/** Every day or month of the period, with the part of it inside. */
export function periodBuckets(
  period: Period,
  bucket: "day" | "month",
): { on: string; from: string; to: string; partial: boolean }[] {
  const buckets = [];
  let on = period.from;
  if (bucket === "month") on = `${on.slice(0, 7)}-01`;

  while (on <= period.to) {
    const { year, month } = parts(on);
    const end = bucket === "month" ? lastOfMonth(year, month) : on;
    buckets.push({
      on,
      from: on < period.from ? period.from : on,
      to: end > period.to ? period.to : end,
      partial: bucketIsPartial(period, on, bucket),
    });
    on = addDays(end, 1);
  }
  return buckets;
}

/**
 * A bucket's own label on an axis: "14" for a day, "Nov" for a month. With
 * `named`, a day carries its month: "14 Nov".
 */
export function bucketLabel(
  day: string,
  bucket: "day" | "month",
  named = false,
): string {
  const { month, date } = parts(day);
  if (bucket === "month") return MONTHS[month - 1]!;
  return named ? `${date} ${MONTHS[month - 1]}` : String(date);
}

/** The longer form a tooltip can afford: "Sat 14 Nov" / "November 2026". */
export function bucketTitle(day: string, bucket: "day" | "month"): string {
  const { year, month, date } = parts(day);

  if (bucket === "month") return `${FULL_MONTHS[month - 1]} ${year}`;

  const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  return `${weekdays[weekdayOf(day)]} ${date} ${MONTHS[month - 1]}`;
}
