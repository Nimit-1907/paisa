import type { AccountChoice } from "@/components/shared/account-select";
import type { CategoryOption } from "@/components/shared/entry-pickers";

export type MemberChoice = { id: string; name: string; isMe: boolean };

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
