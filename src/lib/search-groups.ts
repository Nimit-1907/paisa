import type { TransactionRow } from "@/lib/queries/transactions";

export type MonthGroup = {
  /** `yyyy-mm` in the user's own timezone. */
  key: string;
  /** "November 2026". */
  label: string;
  rows: TransactionRow[];
  /** What went out and what came in, over the rows in this group. */
  expense: bigint;
  income: bigint;
};

/**
 * Search results into months, in the order they arrived.
 *
 * The month is the user's, not UTC's: a record logged at 00:30 on the first
 * belongs to the month they were living in, which is what every other total
 * in this app agrees on. Insertion order is kept rather than sorted, because
 * the rows come back newest first and that is the order to read them in.
 *
 * A transfer counts for neither. It moves money between the
 * user's own accounts, and counting it would make a search for "transfer"
 * look like income.
 */
export function groupByMonth(
  rows: TransactionRow[],
  timeZone: string,
): MonthGroup[] {
  const keyOf = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
  });
  const labelOf = new Intl.DateTimeFormat("en-IN", {
    timeZone,
    month: "long",
    year: "numeric",
  });

  const groups = new Map<string, MonthGroup>();

  for (const row of rows) {
    const when = new Date(row.occurredAt);
    const key = keyOf.format(when);

    let group = groups.get(key);
    if (!group) {
      group = {
        key,
        label: labelOf.format(when),
        rows: [],
        expense: 0n,
        income: 0n,
      };
      groups.set(key, group);
    }

    group.rows.push(row);
    if (row.type === "income") group.income += BigInt(row.amount);
    if (row.type === "expense") group.expense += BigInt(row.amount);
  }

  return [...groups.values()];
}

/**
 * The last six months as bars, oldest first, or null when they would not say
 * anything: fewer than two of them have something.
 *
 * `complete` is false when the search found more than it sent back. The
 * oldest month that did arrive is then only part of a month, and it and
 * everything before it are left out rather than drawn short.
 */
export function monthBars(
  groups: readonly MonthGroup[],
  kind: "expense" | "income",
  thisMonth: string,
  complete: boolean,
): { key: string; amount: bigint; known: boolean }[] | null {
  const cut = complete ? "" : (groups.at(-1)?.key ?? "");
  const [year, month] = thisMonth.split("-").map(Number);
  const bars = Array.from({ length: 6 }, (_, index) => {
    const key = new Date(Date.UTC(year!, month! - 1 - (5 - index), 1))
      .toISOString()
      .slice(0, 7);
    const known = complete || key > cut;
    const group = groups.find((each) => each.key === key);
    return { key, amount: known ? (group?.[kind] ?? 0n) : 0n, known };
  });
  return bars.filter((bar) => bar.amount > 0n).length < 2 ? null : bars;
}
