import type { AccountChoice } from "@/components/shared/account-select";
import type { CategoryOption } from "@/components/shared/entry-pickers";
import { dateFormat } from "@/lib/date-format";
import type { Payment } from "@/lib/split";

export type MemberChoice = {
  id: string;
  name: string;
  isMe: boolean;
  /** Uses Paisa, so can say whether a payment arrived. */
  joined: boolean;
  upiId: string | null;
};

/** What posting to your own records needs, when the group is in your currency. */
export type Posting = {
  /** False when the group is in another currency than yours. */
  allowed: boolean;
  accounts: AccountChoice[];
  categories: CategoryOption[];
};

/** A member's name, or "You". */
export function who(member: MemberChoice | undefined): string {
  if (!member) return "Someone";
  return member.isMe ? "You" : member.name;
}

/** "You pay Ravi", "Ravi pays you". */
export function paymentWords(
  from: MemberChoice | undefined,
  to: MemberChoice | undefined,
): string {
  return `${who(from)} ${from?.isMe ? "pay" : "pays"} ${to?.isMe ? "you" : who(to)}`;
}

/** Whether you are one of the two people in it. */
export function isMine(payment: Payment, myMemberId: string): boolean {
  return payment.fromId === myMemberId || payment.toId === myMemberId;
}

const DAY = dateFormat({ timeZone: "UTC", day: "numeric", month: "short" });

/** "28 Dec", from a `yyyy-mm-dd`. */
export const dayOf = (iso: string) => DAY.format(new Date(`${iso}T00:00:00Z`));

/** How much a balance is, whichever way it goes. */
export const size = (net: bigint) => (net < 0n ? -net : net);
