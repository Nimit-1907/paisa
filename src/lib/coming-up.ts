import { DUE_SOON_DAYS, type DueRule } from "@/lib/due-soon";
import { addDays, dayDifference, occurrencesBetween } from "@/lib/recurrence";
import {
  type RecurringRule,
  ruleTitle,
  scheduleOf,
} from "@/lib/recurring-rule";

export type ComingBill = {
  key: string;
  title: string;
  /** The next day it is due, `yyyy-mm-dd`. */
  on: string;
  /** One payment, minor units as text. */
  amount: string;
  /** How many payments are left this month: 3 for a weekly top-up. */
  times: number;
  /** A recurring rule can be paid from here; a card or a debt cannot. */
  rule: { id: string; dueOn: string } | null;
  /** Where the rest of it lives. */
  href: string;
};

/**
 * Everything still to pay this month, soonest first.
 *
 * To the end of the month, because that is what the budget sets aside, and
 * never less than the week Activity calls "due soon", so a bill named there
 * is always here too.
 */
export function comingUp({
  rules,
  others,
  today,
  endsOn,
}: {
  rules: RecurringRule[];
  /** Card bills and debts, with the screen each is settled on. */
  others: (DueRule & { href: string })[];
  today: string;
  /** The last day of the month. */
  endsOn: string;
}): {
  bills: ComingBill[];
  /** What this month still has to pay. */
  total: string;
  /** What the first days of next month take: another month's money. */
  later: string;
  days: string[];
} {
  const week = addDays(today, DUE_SOON_DAYS);
  const until = week > endsOn ? week : endsOn;
  const days = new Set<string>();
  const bills: ComingBill[] = [];
  let total = 0n;
  let later = 0n;
  // Each payment by its own day: a weekly bill can fall on both sides.
  const count = (date: string, amount: string) => {
    if (date > endsOn) later += BigInt(amount);
    else total += BigInt(amount);
  };

  for (const rule of rules) {
    if (!rule.active || rule.type !== "expense" || !rule.dueOn) continue;
    const dates = occurrencesBetween(scheduleOf(rule), rule.dueOn, until);
    const on = dates[0];
    if (!on || on < today) continue;
    // Next week's payment of a weekly bill is next month's money, unless it
    // is the only one there is to show.
    const inMonth = dates.filter((date) => date <= endsOn);
    inMonth.forEach((date) => days.add(date));
    dates.forEach((date) => count(date, rule.amount));
    bills.push({
      key: `${rule.id}-${on}`,
      title: ruleTitle(rule),
      on,
      amount: rule.amount,
      times: Math.max(1, inMonth.length),
      rule: { id: rule.id, dueOn: rule.dueOn },
      href: `/recurring/${rule.id}`,
    });
  }

  for (const other of others) {
    if (!other.dueOn || other.dueOn > until) continue;
    if (dayDifference(today, other.dueOn) < 0) continue;
    days.add(other.dueOn);
    count(other.dueOn, other.amount);
    bills.push({
      key: `${other.href}-${other.dueOn}`,
      title: other.note ?? "A bill",
      on: other.dueOn,
      amount: other.amount,
      times: 1,
      rule: null,
      href: other.href,
    });
  }

  bills.sort(
    (a, b) => a.on.localeCompare(b.on) || a.title.localeCompare(b.title),
  );
  return {
    bills,
    total: total.toString(),
    later: later.toString(),
    days: [...days],
  };
}
