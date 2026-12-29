import type {
  AccountOption,
  CategoryOption,
} from "@/components/shared/entry-pickers";
import { parseAmount } from "@/lib/amount";
import { instantToLocal, localToInstant } from "@/lib/dates";
import { dayName } from "@/lib/day-name";
import type { TransactionRow } from "@/lib/queries/transactions";
import type { TransactionFilters } from "@/lib/schemas/transactions";

/** Newest first, the order the server sends. */
export const byNewest = (a: TransactionRow, b: TransactionRow) =>
  b.occurredAt.localeCompare(a.occurredAt) || b.id.localeCompare(a.id);

/**
 * Merges two lists of rows by id, newest first.
 *
 * The first list wins where both have a row, which is how a refreshed first
 * page updates what is on screen without discarding the pages below it.
 */
export function mergeRows(
  preferred: TransactionRow[],
  existing: TransactionRow[],
  deleted: ReadonlySet<string>,
): TransactionRow[] {
  const byId = new Map<string, TransactionRow>();
  for (const row of existing) byId.set(row.id, row);
  for (const row of preferred) byId.set(row.id, row);

  return [...byId.values()]
    .filter((row) => !deleted.has(row.id))
    .sort(byNewest);
}

/** The local day a record is on, `yyyy-mm-dd`. */
export const localDay = (row: TransactionRow, timeZone: string) =>
  instantToLocal(row.occurredAt, timeZone).slice(0, 10);

export type DayGroup = { key: string; label: string; rows: TransactionRow[] };

/** Rows under the local day each was on, in the order they came. */
export function groupByDay(
  rows: TransactionRow[],
  timeZone: string,
  today: string,
): DayGroup[] {
  const groups = new Map<string, DayGroup>();
  for (const row of rows) {
    const key = localDay(row, timeZone);
    const group = groups.get(key);
    if (group) group.rows.push(row);
    else groups.set(key, { key, label: dayName(key, today), rows: [row] });
  }
  return [...groups.values()];
}

/**
 * Whether a record just saved belongs in the list on screen.
 *
 * `null` when only the server can say, which is when a filter reads
 * something this does not repeat: a search, a tag, an amount, "Worth it?".
 */
export function belongs(
  row: TransactionRow,
  {
    from,
    to,
    timeZone,
    filters,
  }: {
    /** The first and last local day shown; empty for no end. */
    from: string;
    to: string;
    timeZone: string;
    filters: TransactionFilters;
  },
): boolean | null {
  const day = localDay(row, timeZone);
  if (from && day < from) return false;
  if (to && day > to) return false;
  if (filters.types?.length && !filters.types.includes(row.type)) return false;
  if (
    filters.accountIds?.length &&
    !filters.accountIds.includes(row.accountId) &&
    !(row.toAccountId && filters.accountIds.includes(row.toAccountId))
  ) {
    return false;
  }
  if (
    filters.categoryIds?.length &&
    !(row.categoryId && filters.categoryIds.includes(row.categoryId))
  ) {
    return false;
  }
  return filters.search ||
    filters.tagNames?.length ||
    filters.minAmount ||
    filters.maxAmount ||
    filters.worth
    ? null
    : true;
}

/** A row good enough to show while the server catches up. */
export function toOptimisticRow(
  values: {
    type: TransactionRow["type"];
    amount: string;
    accountId: string;
    toAccountId: string | null;
    categoryId: string | null;
    note: string | null;
    payee: string | null;
    tags: string[];
    occurredAt: string;
  },
  {
    editing,
    accounts,
    categories,
    timeZone,
    decimals,
  }: {
    /** The record being edited, for what the form does not carry. */
    editing: { id: string; row: TransactionRow | undefined } | null;
    accounts: AccountOption[];
    categories: CategoryOption[];
    timeZone: string;
    decimals: number;
  },
): TransactionRow | null {
  const account = accounts.find((item) => item.id === values.accountId);
  const toAccount = accounts.find((item) => item.id === values.toAccountId);
  const category = categories.find((item) => item.id === values.categoryId);

  const occurred = localToInstant(values.occurredAt, timeZone);
  if (!occurred) return null;

  // The same evaluation the server will do, so the placeholder row shows the
  // amount that is about to be saved rather than an approximation of it.
  const calculated = parseAmount(values.amount, decimals);
  if (!calculated.ok) return null;

  return {
    id: editing?.id ?? `optimistic-${temporaryId()}`,
    type: values.type,
    amount: calculated.minor.toString(),
    note: values.note,
    payee: values.payee,
    tags: [...values.tags].sort((a, b) => a.localeCompare(b)),
    occurredAt: occurred.toISOString(),
    accountId: values.accountId,
    accountName: account?.name ?? "",
    toAccountId: values.toAccountId,
    toAccountName: toAccount?.name ?? null,
    categoryId: values.categoryId,
    categoryName: category?.name ?? null,
    categoryIcon: category?.icon ?? null,
    categoryTint: category?.tint ?? null,
    recurringRuleId: editing?.row?.recurringRuleId ?? null,
    recurringFrequency: editing?.row?.recurringFrequency ?? null,
    worthIt: editing?.row?.worthIt ?? null,
  };
}

/**
 * An id for a row that only exists until the server answers.
 *
 * crypto.randomUUID is only defined in a secure context, and a phone loading
 * the app over plain HTTP on the LAN is not one, which is exactly how this
 * gets tested on a real device.
 */
function temporaryId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
