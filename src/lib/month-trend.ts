import { cycleBounds, cycleDayNumber, cycleOf } from "@/lib/cycle";
import { dateFormat } from "@/lib/date-format";
import { addDays, dayDifference } from "@/lib/recurrence";

/**
 * What went out over a month, up to and including one day of it.
 *
 * The trend pill on Records compares this month with last month. On the
 * 17th, the fair comparison is the 1st to the 17th of last month: against
 * the whole of it, this month looks cheaper every day until the last. A
 * `null` cut-off takes the whole month, for a month that is already over.
 */
export function expenseThrough(
  days: readonly { on: string; expense: string }[],
  lastDay: number | null,
  /** The first day of that month, when it does not start on the 1st. */
  startsOn?: string,
): bigint {
  let total = 0n;
  for (const day of days) {
    const start = startsOn ?? `${day.on.slice(0, 8)}01`;
    const number = dayDifference(start, day.on) + 1;
    if (lastDay !== null && number > lastDay) continue;
    total += BigInt(day.expense);
  }
  return total;
}

const SHORT_MONTH = dateFormat({ timeZone: "UTC", month: "short" });
const LONG_MONTH = dateFormat({ timeZone: "UTC", month: "long" });

function dayMonth(
  day: string,
  format = SHORT_MONTH,
): { date: number; month: string } {
  return {
    date: Number(day.slice(8, 10)),
    month: format.format(new Date(`${day}T00:00:00Z`)),
  };
}

/**
 * What the trend pill compares against: "1–17 Oct" while the month is
 * running, "Oct" once it is over. `today` is the local date, YYYY-MM-DD.
 *
 * With a payday start the stretch is the same number of days from the
 * start of last month's cycle: "20 Nov–6 Dec".
 */
export function comparedWith(
  year: number,
  month: number,
  today: string,
  startDay = 1,
  /** In a sentence: "1 to 17 October". */
  words = false,
): string {
  const format = words ? LONG_MONTH : SHORT_MONTH;
  const previous =
    month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };
  const name = format.format(
    new Date(Date.UTC(previous.year, previous.month - 1, 1)),
  );

  const current = cycleOf(today, startDay);
  const running = current.year === year && current.month === month;
  if (!running) return name;

  const bounds = cycleBounds(previous.year, previous.month, startDay);
  const through = Math.min(cycleDayNumber(today, startDay), bounds.days);
  const end = addDays(bounds.startsOn, through - 1);

  const from = dayMonth(bounds.startsOn, format);
  const to = dayMonth(end, format);
  const dash = words ? " to " : "–";
  if (through === 1) return `${from.date} ${from.month}`;
  if (from.month === to.month)
    return `${from.date}${dash}${to.date} ${to.month}`;
  return `${from.date} ${from.month}${dash}${to.date} ${to.month}`;
}

/**
 * The month card's label. `pastMonth` is the month's short name when it is
 * over, null while it is running.
 */
export function spentLabel(pastMonth: string | null): string {
  return pastMonth ? `Spent in ${pastMonth}` : "Spent this month";
}
