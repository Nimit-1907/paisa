import { cycleOf, DEFAULT_START_DAY } from "@/lib/cycle";
import { type CurrencySettings } from "@/lib/money";
import { currencyOf, getProfile } from "@/lib/profile";
import { localToday } from "@/lib/dates";

/** Where a profile has no timezone of its own (CLAUDE.md: India first). */
export const DEFAULT_TIME_ZONE = "Asia/Kolkata";

export type SelectedMonth = {
  year: number;
  month: number;
  /** The latest month worth offering: "now" where the user is. */
  maxYear: number;
  maxMonth: number;
};

/**
 * Reads `?m=2026-11`, falling back to the month the user is currently in.
 *
 * Anything unparseable or in the future falls back too, the parameter comes
 * from the URL bar, and a month in 1823 is not worth a query.
 */
export function selectedMonth(
  value: string | undefined,
  timeZone: string,
  /** With a payday start, the month you are in can be last calendar month. */
  startDay: number = DEFAULT_START_DAY,
): SelectedMonth {
  const now = cycleOf(localToday(timeZone), startDay);
  const fallback = {
    year: now.year,
    month: now.month,
    maxYear: now.year,
    maxMonth: now.month,
  };

  const match = /^(\d{4})-(\d{2})$/.exec(value ?? "");
  if (!match) return fallback;

  const year = Number(match[1]);
  const month = Number(match[2]);

  if (month < 1 || month > 12) return fallback;
  if (year < 1970 || year > now.year + 1) return fallback;
  if (year * 12 + month > now.year * 12 + now.month) return fallback;

  return { ...fallback, year, month };
}

/**
 * Everything a month-scoped page needs: which month is selected, the
 * timezone that decides where it starts, and the currency to render in.
 *
 * Records, Analysis and Budgets had grown their own copy of this, each with
 * its own hard-coded fallback timezone.
 */
export async function getMonthContext(m: string | undefined): Promise<{
  month: SelectedMonth;
  timeZone: string;
  currency: CurrencySettings;
  /** The day a month starts on; 1 is the calendar month. */
  startDay: number;
}> {
  const profile = await getProfile();
  const timeZone = profile?.timezone ?? DEFAULT_TIME_ZONE;

  const startDay = profile?.month_start_day ?? DEFAULT_START_DAY;

  return {
    month: selectedMonth(m, timeZone, startDay),
    timeZone,
    currency: currencyOf(profile),
    startDay,
  };
}
