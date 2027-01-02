import { z } from "zod";

import { formatMoney } from "@/lib/money";

/** What take_reminders() hands over for one person's tomorrow. */
export const reminderSchema = z.object({
  user_id: z.string(),
  due_on: z.string(),
  seconds_left: z.number(),
  currency_symbol: z.string(),
  decimal_places: z.number(),
  bills: z
    .array(
      z.object({
        kind: z.enum(["rule", "card"]),
        id: z.string(),
        name: z.string(),
        /** Minor units as text. */
        amount: z.string(),
      }),
    )
    .min(1),
  devices: z
    .array(
      z.object({
        id: z.string(),
        endpoint: z.string(),
        p256dh: z.string(),
        auth: z.string(),
      }),
    )
    .nullable(),
});

export type Reminder = z.infer<typeof reminderSchema>;

/** What public/sw.js draws. */
export type ReminderMessage = {
  title: string;
  body: string;
  /** Replaces an earlier copy of itself rather than stacking on it. */
  tag: string;
  /** Where a tap goes. */
  path: string;
};

/** A note can be 500 characters; a lock screen line is about forty. */
const LONGEST_NAME = 40;
const NAMED = 3;

const short = (name: string) =>
  [...name].length > LONGEST_NAME
    ? `${[...name]
        .slice(0, LONGEST_NAME - 1)
        .join("")
        .trimEnd()}…`
    : name;

/** One notification for one day, however many bills it has. */
export function reminderMessage(
  reminder: Pick<
    Reminder,
    "due_on" | "currency_symbol" | "decimal_places" | "bills"
  >,
): ReminderMessage {
  const money = (minor: bigint) =>
    formatMoney(minor, {
      symbol: reminder.currency_symbol,
      decimals: reminder.decimal_places,
      paise: "trim",
    });
  const { bills } = reminder;
  const tag = `bills-${reminder.due_on}`;
  const [first] = bills;

  if (bills.length === 1 && first) {
    const card = first.kind === "card";
    return {
      title: `${short(first.name)} ${money(BigInt(first.amount))} is due tomorrow`,
      // The two differ in what is left to do, so it says which.
      body: card
        ? "Record the payment in Paisa once it is paid"
        : "Paisa will record it tomorrow",
      tag,
      path: card ? `/accounts/${first.id}` : `/recurring/${first.id}`,
    };
  }

  const total = bills.reduce((sum, bill) => sum + BigInt(bill.amount), 0n);
  const names = bills
    .slice(0, NAMED)
    .map((bill) => `${short(bill.name)} ${money(BigInt(bill.amount))}`);
  const more = bills.length - names.length;
  return {
    title: `${bills.length} bills due tomorrow: ${money(total)}`,
    body: names.join(", ") + (more > 0 ? ` and ${more} more` : ""),
    tag,
    path: "/home",
  };
}
