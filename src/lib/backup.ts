/** A Paisa backup, as backup_data() writes it. Only what the app reads. */
export type BackupFile = {
  app: "paisa";
  version: 1;
  exported_at: string;
  currency: { code: string; decimals: number };
  tables: Record<string, unknown[]>;
};

/** The most a restore takes: well past years of records. */
export const MAX_BACKUP_BYTES = 25 * 1024 * 1024;

/** The tables named in what a restore says, and their words. */
const NOUNS: [table: string, one: string, many: string][] = [
  ["transactions", "record", "records"],
  ["accounts", "account", "accounts"],
  ["categories", "category", "categories"],
  ["recurring_rules", "recurring rule", "recurring rules"],
  ["budgets", "budget", "budgets"],
  ["investments", "investment", "investments"],
  ["investment_entries", "investment entry", "investment entries"],
  ["people", "person", "people"],
  ["debt_movements", "lent or borrowed entry", "lent or borrowed entries"],
  ["month_budgets", "month budget", "month budgets"],
  ["tags", "tag", "tags"],
];

/**
 * The file as a backup, or why it is not one. Checked before anything is
 * sent: a wrong file is a sentence now, not a database error later.
 */
export function readBackup(
  text: string,
): { ok: true; backup: BackupFile } | { ok: false; error: string } {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch {
    return { ok: false, error: "That file is not a Paisa backup." };
  }
  if (
    typeof value !== "object" ||
    value === null ||
    (value as { app?: unknown }).app !== "paisa" ||
    typeof (value as { tables?: unknown }).tables !== "object"
  ) {
    return { ok: false, error: "That file is not a Paisa backup." };
  }
  if ((value as { version?: unknown }).version !== 1) {
    return {
      ok: false,
      error: "That backup is from a newer Paisa. Update the app, then restore.",
    };
  }
  const file = value as {
    tables?: unknown;
    currency?: { code?: unknown; decimals?: unknown } | null;
    exported_at?: unknown;
  };
  if (
    typeof file.tables !== "object" ||
    file.tables === null ||
    Array.isArray(file.tables) ||
    typeof file.currency?.code !== "string" ||
    typeof file.currency.decimals !== "number" ||
    typeof file.exported_at !== "string" ||
    Number.isNaN(Date.parse(file.exported_at))
  ) {
    return { ok: false, error: "That backup is damaged and cannot be read." };
  }
  return { ok: true, backup: value as BackupFile };
}

/** "100 records, 4 accounts and 4 recurring rules": what a count holds. */
export function describeCounts(counts: Record<string, number>): string {
  const parts = NOUNS.flatMap(([table, one, many]) => {
    const count = counts[table] ?? 0;
    return count > 0 ? [`${count} ${count === 1 ? one : many}`] : [];
  });
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0];
  return `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

/**
 * What a restore added, as the toast says it: by name for what people know
 * by name, as items for the rest (which tags a record has, dismissed
 * suggestions), and null when nothing at all came back.
 */
export function describeAdded(added: Record<string, number>): string | null {
  const total = Object.values(added).reduce((sum, count) => sum + count, 0);
  if (total === 0) return null;
  const named = describeCounts(added);
  if (named) return named;
  return total === 1 ? "1 item" : `${total} items`;
}

/** How many rows each table of a backup holds. */
export function countsOf(backup: BackupFile): Record<string, number> {
  return Object.fromEntries(
    Object.entries(backup.tables).map(([table, rows]) => [
      table,
      Array.isArray(rows) ? rows.length : 0,
    ]),
  );
}
