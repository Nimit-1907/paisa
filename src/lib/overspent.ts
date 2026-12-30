import type { RecurringRule } from "@/lib/recurring-rule";

/**
 * How much more went out than came in, or null when there is nothing to say.
 *
 * Nothing is said to somebody who records no income, for whom every month
 * would look like a loss, nor while a recurring income is still due this
 * month: a salary paid on the 28th is not overspending on the 10th.
 */
export function overspent({
  income,
  expense,
  rules,
  endsOn,
  running,
}: {
  income: bigint;
  expense: bigint;
  rules: Pick<RecurringRule, "type" | "active" | "dueOn">[];
  /** The last day of the month. */
  endsOn: string;
  running: boolean;
}): bigint | null {
  if (income <= 0n || expense <= income) return null;
  const incomeToCome =
    running &&
    rules.some(
      (rule) =>
        rule.active &&
        rule.type === "income" &&
        rule.dueOn !== null &&
        rule.dueOn <= endsOn,
    );
  return incomeToCome ? null : expense - income;
}
