import type { TransactionType } from "@/lib/schemas/transactions";

export type EntryStatus = { tone: "info" | "warning"; text: string };

type StatusAccount = {
  name: string;
  /** What it holds without this record in it. Null when nobody could say. */
  balance: bigint | null;
  /** A card or a loan, which is below zero by nature. */
  owes: boolean;
};

/**
 * What an account holds without the record being edited in it.
 *
 * The balance has already felt that record, so taking the new amount off it
 * as well would count it twice: opening a transfer that emptied an account
 * and changing nothing would say it goes below zero.
 */
export function balanceWithout(
  balance: bigint,
  accountId: string,
  record: {
    type: TransactionType;
    amount: string;
    accountId: string;
    toAccountId: string | null;
  } | null,
): bigint {
  if (!record) return balance;
  const amount = BigInt(record.amount);
  let held = balance;
  if (record.accountId === accountId) {
    held += record.type === "income" ? -amount : amount;
  }
  if (record.toAccountId === accountId) held -= amount;
  return held;
}

/**
 * The one line under the amount on Add Record: what this record does.
 *
 * One line rather than a warning box per problem, so nothing on the screen
 * moves when it changes. The worst news wins: an account going below zero,
 * then a month going over its limit, then what is left.
 */
export function entryStatus({
  type,
  amount,
  account,
  monthLeft,
  format,
}: {
  type: TransactionType;
  /** Minor units; zero while nothing is typed. */
  amount: bigint;
  /** The account the money leaves, or for income the one it reaches. */
  account: StatusAccount | null;
  /**
   * Left of the month's limit without this record in it. Null when there is
   * no limit, or the record is dated outside the running month.
   */
  monthLeft: bigint | null;
  format: (minor: bigint) => string;
}): EntryStatus {
  const typed = amount > 0n;

  if (typed && type !== "income" && account && !account.owes) {
    if (account.balance !== null && account.balance - amount < 0n) {
      return {
        tone: "warning",
        text: `This takes ${account.name} to ${format(account.balance - amount)}`,
      };
    }
  }

  if (type === "expense" && monthLeft !== null) {
    const left = monthLeft - amount;
    if (left < 0n) {
      return { tone: "warning", text: `${format(-left)} over budget` };
    }
    return {
      tone: "info",
      text: `${format(left)} left ${typed ? "after this" : "to spend"}`,
    };
  }

  if (type === "transfer") {
    return {
      tone: "info",
      // "Nobody checked" is not "nothing to worry about".
      text:
        account && account.balance === null
          ? "Balances could not be checked"
          : "Moves money, spends nothing",
    };
  }

  if (!account) return { tone: "info", text: "Choose an account" };
  if (account.balance === null) {
    return {
      tone: "info",
      text: `${type === "income" ? "Into" : "From"} ${account.name}`,
    };
  }

  const after =
    type === "income" ? account.balance + amount : account.balance - amount;
  return {
    tone: "info",
    text: `${account.name}: ${format(after)}${typed ? " after this" : ""}`,
  };
}
