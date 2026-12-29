/**
 * What a record is called: its note, or who was paid, or its category.
 *
 * One answer, so the row, the sheet a tap opens and the search it leads to
 * never call the same record by different names.
 */
export function recordName(record: {
  type: "expense" | "income" | "transfer";
  note: string | null;
  payee: string | null;
  categoryName: string | null;
}): string {
  return (
    record.note ??
    record.payee ??
    (record.type === "transfer"
      ? "Transfer"
      : (record.categoryName ?? "No category"))
  );
}
