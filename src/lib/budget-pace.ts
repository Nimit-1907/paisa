import { occurrencesBetween } from "@/lib/recurrence";
import { type RecurringRule, scheduleOf } from "@/lib/recurring-rule";

/** Days of a month gone before a projection is worth showing. */
export const PROJECTION_MIN_DAYS = 3;

type BillRule = Pick<
  RecurringRule,
  | "type"
  | "active"
  | "amount"
  | "categoryId"
  | "nextRunOn"
  | "frequency"
  | "interval"
  | "startDate"
  | "anchorDay"
  | "endDate"
  | "skippedDates"
>;

/**
 * Each payment recurring rules will still take before the month ends:
 * active expense rules, every occurrence from where each rule's cursor
 * stands (which is past whatever it already posted) to the last day.
 */
export function billsToCome(
  rules: BillRule[],
  monthEnd: string,
): { on: string; categoryId: string | null; amount: bigint }[] {
  return rules
    .filter((rule) => rule.active && rule.type === "expense")
    .flatMap((rule) =>
      occurrencesBetween(scheduleOf(rule), rule.nextRunOn, monthEnd).map(
        (on) => ({
          on,
          categoryId: rule.categoryId,
          amount: BigInt(rule.amount),
        }),
      ),
    );
}

/**
 * Those payments added up, in minor units. `inCategories`, when given,
 * keeps only those categories, for a screen that counts budgeted
 * categories alone.
 */
export function billsStillDue(
  rules: BillRule[],
  monthEnd: string,
  inCategories?: Set<string>,
): bigint {
  let total = 0n;
  for (const bill of billsToCome(rules, monthEnd)) {
    if (
      inCategories &&
      (!bill.categoryId || !inCategories.has(bill.categoryId))
    ) {
      continue;
    }
    total += bill.amount;
  }
  return total;
}

/**
 * What can be spent a day for the rest of the month once the bills still
 * due are set aside, or null when there is nothing to divide (the month is
 * over, or nothing is left).
 */
export function safePerDay({
  left,
  billsDue,
  daysLeft,
}: {
  left: bigint;
  billsDue: bigint;
  daysLeft: number;
}): bigint | null {
  if (daysLeft <= 0) return null;
  const free = left - billsDue;
  return free > 0n ? free / BigInt(daysLeft) : 0n;
}

/**
 * Where the month will end at this pace, or null while too little of it has
 * gone to say ("Not enough data yet").
 *
 * The everyday spending (what bills did not take) is carried forward at its
 * daily rate; the bills still due are added once. Treating rent paid on the
 * 3rd as a daily habit would project a month of rents.
 */
export function projectMonth({
  spent,
  recurringSpent,
  billsDue,
  daysElapsed,
  daysInMonth,
}: {
  spent: bigint;
  recurringSpent: bigint;
  billsDue: bigint;
  /** Today included. */
  daysElapsed: number;
  daysInMonth: number;
}): bigint | null {
  if (daysElapsed < PROJECTION_MIN_DAYS || daysElapsed > daysInMonth)
    return null;
  const everyday = spent - recurringSpent;
  const daily = everyday > 0n ? everyday / BigInt(daysElapsed) : 0n;
  return spent + daily * BigInt(daysInMonth - daysElapsed) + billsDue;
}
