import { nextDueDate } from "@/lib/card-due";
import { dayDifference } from "@/lib/recurrence";
import { dateFormat } from "@/lib/date-format";

/** What the due line needs from a rule. */
export type DueRule = {
  type: "expense" | "income" | "transfer";
  amount: string;
  note: string | null;
  categoryName: string | null;
  active: boolean;
  dueOn: string | null;
};

export type DueSoon = {
  count: number;
  /** Minor units, as text. */
  total: string;
  /** The last of the due dates, `yyyy-mm-dd`. */
  by: string;
  /** The one rule's name, when there is only one. */
  only: string | null;
};

/**
 * How far ahead "due soon" looks, on every screen that says it: Home,
 * Activity and Recurring. One number, so they cannot count differently.
 */
export const DUE_SOON_DAYS = 7;

/**
 * The expenses recurring rules will take in the next few days, for the one
 * line under the month card on Records. Income is not a bill, and a
 * transfer moves money between the user's own accounts, so both are left
 * out. Null when nothing is due.
 */
export function dueSoon(rules: DueRule[], today: string): DueSoon | null {
  const due = rules.filter(
    (rule) =>
      rule.active &&
      rule.type === "expense" &&
      rule.dueOn !== null &&
      dayDifference(today, rule.dueOn) >= 0 &&
      dayDifference(today, rule.dueOn) <= DUE_SOON_DAYS,
  );
  if (due.length === 0) return null;

  const by = due
    .map((rule) => rule.dueOn!)
    .sort()
    .at(-1)!;
  const total = due.reduce((sum, rule) => sum + BigInt(rule.amount), 0n);
  const only =
    due.length === 1
      ? (due[0]!.note ?? due[0]!.categoryName ?? "A bill")
      : null;

  return { count: due.length, total: total.toString(), by, only };
}

const WEEKDAY = dateFormat({ timeZone: "UTC", weekday: "short" });

/**
 * "today", "tomorrow", or the weekday. A week away is today's own weekday,
 * so that one is "next Tue".
 */
export function dueWhen(day: string, today: string): string {
  const difference = dayDifference(today, day);
  if (difference <= 0) return "today";
  if (difference === 1) return "tomorrow";
  const weekday = WEEKDAY.format(new Date(`${day}T00:00:00Z`));
  return difference >= 7 ? `next ${weekday}` : weekday;
}

/**
 * The words before the amount: "Rent due tomorrow", "2 bills due by Wed".
 * One bill is named; several are counted, by the last of their dates.
 */
export function dueText(soon: DueSoon, today: string): string {
  const when = dueWhen(soon.by, today);
  if (soon.only) return `${soon.only} due ${when}`;
  return `${soon.count} bills due ${when === "today" ? "today" : `by ${when}`}`;
}

/**
 * Card bills as the due line counts them: what each card owes, due on its
 * next due day. Cards with no due day, or nothing owed, have no bill.
 */
export function cardBills(
  accounts: {
    name: string;
    type: string;
    due_day: number | null;
    balance: string | null;
  }[],
  today: string,
): DueRule[] {
  return accounts
    .filter(
      (account) =>
        account.type === "card" &&
        account.due_day !== null &&
        account.balance !== null &&
        BigInt(account.balance) < 0n,
    )
    .map((account) => ({
      type: "expense" as const,
      amount: (-BigInt(account.balance!)).toString(),
      note: `${account.name} bill`,
      categoryName: null,
      active: true,
      dueOn: nextDueDate(account.due_day!, today),
    }));
}

/**
 * Money you owe people with a settle-by date: due like a bill, for what is
 * due on that date rather than everything owed to them.
 */
export function debtsDue(
  people: {
    name: string;
    owed: string;
    dueOn: string | null;
    dueAmount: string | null;
  }[],
): DueRule[] {
  return people
    .filter(
      (person) =>
        person.dueOn !== null &&
        person.dueAmount !== null &&
        BigInt(person.owed) < 0n,
    )
    .map((person) => ({
      type: "expense" as const,
      amount: person.dueAmount!,
      note: `Pay ${person.name} back`,
      categoryName: null,
      active: true,
      dueOn: person.dueOn,
    }));
}
