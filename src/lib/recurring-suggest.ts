import {
  addDays,
  dayDifference,
  daysInMonth,
  scheduledOnOrAfter,
} from "@/lib/recurrence";
import type { RecurrenceFrequency } from "@/lib/schemas/transactions";

/** Alike records, as `recurring_candidates()` groups them. */
export type Candidate = {
  /** What groups them: also what "Not a repeat" remembers. */
  key: string;
  type: "expense" | "income";
  categoryId: string;
  accountId: string;
  /** The payee, or the note. */
  label: string;
  /** Local days, oldest first. */
  dates: string[];
  /** Minor units, one per date. */
  amounts: bigint[];
};

/** A rule worth offering, ready to fill the rule sheet. */
export type SuggestedRule = {
  key: string;
  type: "expense" | "income";
  categoryId: string;
  accountId: string;
  label: string;
  frequency: Extract<RecurrenceFrequency, "weekly" | "monthly">;
  /**
   * The latest amount, minor units as text: a price that rose is the
   * price now. Text because it crosses to a client component.
   */
  amount: string;
  /** How many records it was seen in. */
  seen: number;
  lastOn: string;
  /** The first date on its rhythm after the last one, and not before today. */
  nextOn: string;
  /** A monthly one's day of the month: the 31st even when next is the 30th. */
  anchorDay?: number;
};

/** Gaps a rhythm may take, in days, and how many records make one. */
const RHYTHMS = [
  { frequency: "weekly", min: 6, max: 8, period: 7, needs: 4 },
  { frequency: "monthly", min: 26, max: 34, period: 30, needs: 3 },
] as const;

/**
 * Whether alike records keep a rhythm steady enough to offer as a rule.
 *
 * Precision over reach: a wrong suggestion is a chore to dismiss, and a
 * missed one costs nothing that was not already the case. So every gap
 * keeps the rhythm, the amount holds within 10% (a bill, not a habit:
 * a haircut on the same day each month is still a different price), and
 * the last one is recent enough that it has not stopped.
 */
export function suggestRule(
  candidate: Candidate,
  today: string,
): SuggestedRule | null {
  const { dates, amounts } = candidate;
  if (dates.length < 3 || dates.length !== amounts.length) return null;

  const gaps = dates.slice(1).map((day, i) => dayDifference(dates[i], day));
  const rhythm = RHYTHMS.find(
    (each) =>
      dates.length >= each.needs &&
      gaps.every((gap) => gap >= each.min && gap <= each.max),
  );
  if (!rhythm) return null;

  let low = amounts[0];
  let high = amounts[0];
  for (const amount of amounts) {
    if (amount < low) low = amount;
    if (amount > high) high = amount;
  }
  if (low <= 0n || high * 10n > low * 11n) return null;

  const lastOn = dates[dates.length - 1];
  // Half a period late is still on; later than that, it has stopped.
  if (dayDifference(lastOn, today) > Math.ceil(rhythm.period * 1.5)) {
    return null;
  }

  const after = addDays(lastOn, 1);
  const anchorDay =
    rhythm.frequency === "monthly" ? monthlyAnchor(dates) : undefined;
  const nextOn = scheduledOnOrAfter(
    {
      frequency: rhythm.frequency,
      interval: 1,
      startDate: lastOn,
      anchorDay,
    },
    after > today ? after : today,
  );

  return {
    key: candidate.key,
    type: candidate.type,
    categoryId: candidate.categoryId,
    accountId: candidate.accountId,
    label: candidate.label,
    frequency: rhythm.frequency,
    amount: amounts[amounts.length - 1].toString(),
    seen: dates.length,
    lastOn,
    nextOn,
    ...(anchorDay ? { anchorDay } : {}),
  };
}

/**
 * The day of the month a monthly rhythm aims at.
 *
 * The last record's own day, unless it fell on the final day of a short
 * month: a bill paid on the 31st shows up on 28 February, and anchoring on
 * that would move it to the 28th for good. Then it is the latest day the
 * records reached. The rule takes its anchor from its first date, so the
 * next date has to land on this day for the rule to keep it.
 */
function monthlyAnchor(dates: string[]): number {
  const last = dates[dates.length - 1];
  const [year, month, day] = last.split("-").map(Number);
  if (day !== daysInMonth(year, month)) return day;
  return Math.max(...dates.map((date) => Number(date.slice(8, 10))));
}
