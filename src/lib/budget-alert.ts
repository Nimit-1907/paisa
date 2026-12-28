import { type FormatMoneyOptions, formatMoney } from "@/lib/money";

/** The share of a budget at which a save says it is nearly used. */
export const NEARLY = 0.8;

/**
 * The sentence a save adds to its toast when it takes a category past 80%
 * or past 100% of its budget, or null when it crosses neither.
 *
 * Only on the save that crosses a line, not on every save after it: the
 * first expense that takes Food past 80% says so, the next small one does
 * not, and the one that goes over says that. That is what keeps it from
 * nagging without needing anything remembered.
 */
export function budgetAlert({
  category,
  budget,
  spentAfter,
  amount,
  daysLeft,
  money,
}: {
  category: string;
  /** Minor units. */
  budget: bigint;
  /** This month in this category, the new record included. */
  spentAfter: bigint;
  /** The record just saved. */
  amount: bigint;
  /** Days left in the month including today; null for a month that is over. */
  daysLeft: number | null;
  money: FormatMoneyOptions;
}): string | null {
  if (amount <= 0n) return null;

  // A budget rolled down to nothing by earlier overspending (no budget at
  // all never gets here: the caller stops first). The first spend against
  // it is over, and says so once, like any other crossing.
  if (budget <= 0n) {
    if (spentAfter - amount > 0n) return null;
    const over = formatMoney(spentAfter, { ...money, whole: true });
    return `${category} has nothing left this month after earlier overspending. This puts it ${over} over.`;
  }

  const before = spentAfter - amount;
  const limit = formatMoney(budget, { ...money, whole: true });

  if (before <= budget && spentAfter > budget) {
    const over = formatMoney(spentAfter - budget, { ...money, whole: true });
    return `${category} is over its ${limit} budget by ${over}.`;
  }

  // 80% in whole minor units, so no float ever touches the money.
  const nearly = (budget * 8n) / 10n;
  if (before < nearly && spentAfter >= nearly && spentAfter <= budget) {
    const percent = (spentAfter * 100n) / budget;
    const left = budget - spentAfter;
    const leftText = formatMoney(left, { ...money, whole: true });
    const perDay =
      daysLeft && daysLeft > 0
        ? `, ${formatMoney(left / BigInt(daysLeft), { ...money, whole: true })} a day`
        : "";
    return `${category} is at ${percent}% of its ${limit} budget. ${leftText} left${perDay}.`;
  }

  return null;
}
