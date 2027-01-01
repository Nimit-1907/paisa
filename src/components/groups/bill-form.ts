import type { MemberChoice, Posting } from "@/components/groups/types";
import { minorToAmountText } from "@/lib/amount";
import type { GroupBill } from "@/lib/queries/groups";
import type { SplitMode } from "@/lib/split";

/** Everything on the bill screen, as typed. */
export type BillForm = {
  amount: string;
  note: string;
  spentOn: string;
  paidBy: string;
  /** Who it is for. */
  on: string[];
  mode: SplitMode;
  /** Typed amounts; somebody without one shares the rest. */
  typed: Record<string, string>;
  /** Parts each; somebody without any has one. */
  parts: Record<string, string>;
  /** Where your share goes in your own records; "" leaves it out. */
  accountId: string;
  categoryId: string;
};

/** A bill that left the screen unsaved, with all it takes to go on. */
export type KeptBill = {
  form: BillForm;
  /** The bill it was changing, so an edit stays that edit. */
  editing: GroupBill | null;
  /** What it started as, so it still counts as changed. */
  opened: string;
  /** Why it was not saved. Null when it was closed by hand. */
  error: string | null;
};

/** A new bill: today, you paid, and everyone shares it. */
export function newBill({
  members,
  today,
  accountId,
}: {
  members: MemberChoice[];
  today: string;
  accountId: string;
}): BillForm {
  return {
    amount: "",
    note: "",
    spentOn: today,
    paidBy: members.find((member) => member.isMe)?.id ?? "",
    on: members.map((member) => member.id),
    mode: "equal",
    typed: {},
    parts: {},
    accountId,
    categoryId: "",
  };
}

/** A bill already there, split the way it was made. */
export function billToForm(
  bill: GroupBill,
  decimals: number,
  posting: Posting,
): BillForm {
  const inParts = bill.shares.some((share) => share.parts !== null);
  // An amount of nothing, typed, is how somebody was left out before.
  const shares = bill.shares.filter(
    (share) =>
      bill.split === "equal" ||
      share.filled ||
      share.parts !== null ||
      share.amount !== "0",
  );
  const text = (minor: string) => minorToAmountText(minor, decimals);
  return {
    amount: text(bill.amount),
    note: bill.note,
    spentOn: bill.spentOn,
    paidBy: bill.paidBy,
    on: shares.map((share) => share.memberId),
    mode: bill.split === "equal" ? "equal" : inParts ? "parts" : "amounts",
    typed:
      bill.split === "equal" || inParts
        ? {}
        : Object.fromEntries(
            shares
              .filter((share) => !share.filled)
              .map((share) => [share.memberId, text(share.amount)]),
          ),
    parts: Object.fromEntries(
      shares.flatMap((share) =>
        share.parts === null ? [] : [[share.memberId, String(share.parts)]],
      ),
    ),
    accountId: posting.allowed ? (bill.posted?.accountId ?? "") : "",
    categoryId: bill.posted?.categoryId ?? "",
  };
}

/*
 * A kept bill on its way back in through Resume. In memory only: its toast
 * can be tapped on another screen, and the group's own takes it from here.
 */
let waiting: { groupId: string; kept: KeptBill } | null = null;
/** The group's screen, while it is there. False when a bill is open on it. */
let screen: { groupId: string; show: (kept: KeptBill) => boolean } | null =
  null;

/**
 * Hands a kept bill back. `opened` when the group's screen took it, `busy`
 * when it has another bill open, `away` when it is not there: whoever goes
 * to it then finds the bill waiting.
 */
export function resumeBill(
  groupId: string,
  kept: KeptBill,
): "opened" | "busy" | "away" {
  waiting = { groupId, kept };
  if (screen?.groupId !== groupId) return "away";
  if (screen.show(kept)) return "opened";
  waiting = null;
  return "busy";
}

/** The group's screen is there: shows what waits now, and what comes. */
export function onResumeBill(
  groupId: string,
  show: (kept: KeptBill) => boolean,
): () => void {
  const mine = { groupId, show };
  screen = mine;
  if (waiting?.groupId === groupId) show(waiting.kept);
  return () => {
    if (screen === mine) screen = null;
  };
}

/**
 * The kept bill for the screen now opening, once. Only the same one: an edit
 * that was kept must never be saved over another bill.
 */
export function takeBill(
  groupId: string,
  editingId: string | null,
): KeptBill | null {
  if (waiting?.groupId !== groupId) return null;
  if ((waiting.kept.editing?.id ?? null) !== editingId) return null;
  const { kept } = waiting;
  waiting = null;
  return kept;
}
