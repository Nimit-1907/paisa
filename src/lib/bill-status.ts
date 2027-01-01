import type { EntryStatus } from "@/lib/entry-status";

type Like = { id: string; note: string; amount: bigint; spentOn: string };

const DAY_MS = 86_400_000;

/**
 * A bill already there that this one may be: the same amount, at most two
 * days apart, the nearest first. The database asks the same question of the
 * bills this phone has not seen yet.
 */
export function sameBill(
  bills: Like[],
  bill: { amount: bigint; spentOn: string },
): Like | null {
  const apart = (other: Like) =>
    Math.abs(Date.parse(other.spentOn) - Date.parse(bill.spentOn)) / DAY_MS;
  return (
    bills
      .filter((other) => other.amount === bill.amount && apart(other) <= 2)
      .sort((a, b) => apart(a) - apart(b))[0] ?? null
  );
}

/**
 * The one line under a bill's amount: what it does to what you owe and are
 * owed. What stops it from being saved comes first.
 */
export function billStatus({
  amount,
  people,
  left,
  same,
  paid,
  share,
  format,
}: {
  /** Minor units; zero while nothing is typed. */
  amount: bigint;
  /** How many it is for. */
  people: number;
  /** What the split leaves over; below zero, what it has too much. */
  left: bigint;
  /** A bill it looks like, and the day of that one in words. */
  same: { note: string; day: string } | null;
  /** What you put in: all of it or nothing. */
  paid: bigint;
  /** Your part of it. */
  share: bigint;
  format: (minor: bigint) => string;
}): EntryStatus {
  if (people === 0) {
    return { tone: "warning", text: "Pick who it was for" };
  }
  if (amount === 0n) {
    return { tone: "info", text: "Everyone below shares it" };
  }
  if (left !== 0n) {
    return {
      tone: "warning",
      text:
        left > 0n
          ? `${format(left)} still to split`
          : `${format(-left)} too much`,
    };
  }
  if (same) {
    return { tone: "warning", text: `Same as ${same.note}, ${same.day}?` };
  }
  const net = paid - share;
  return {
    tone: "info",
    text:
      net > 0n
        ? `${format(net)} owed to you`
        : net < 0n
          ? `You owe ${format(-net)}`
          : paid > 0n
            ? "Only you share it"
            : "You are not in this one",
  };
}
