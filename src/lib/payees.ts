export type PaidRecord = {
  payee: string | null;
  amount: string;
  categoryIcon: string | null;
  categoryTint: string | null;
  categoryName: string | null;
};

export type PayeeTotal = {
  name: string;
  /** Minor units as text. */
  total: string;
  count: number;
  /** The category this payee is usually booked to. */
  categoryName: string | null;
  categoryIcon: string | null;
  categoryTint: string | null;
};

/**
 * Who was paid, biggest total first.
 *
 * "Swiggy" and "swiggy " are one payee: people type names, and the casing
 * most recently used is the one shown. The records arrive newest first.
 */
export function payeeTotals(records: readonly PaidRecord[]): PayeeTotal[] {
  const byName = new Map<
    string,
    {
      name: string;
      total: bigint;
      count: number;
      categories: Map<
        string,
        { times: number; icon: string | null; tint: string | null }
      >;
    }
  >();

  for (const record of records) {
    const name = record.payee?.trim();
    if (!name) continue;
    const key = name.toLocaleLowerCase();
    const entry = byName.get(key) ?? {
      name,
      total: 0n,
      count: 0,
      categories: new Map(),
    };
    entry.total += BigInt(record.amount);
    entry.count += 1;
    if (record.categoryName) {
      const seen = entry.categories.get(record.categoryName);
      entry.categories.set(record.categoryName, {
        times: (seen?.times ?? 0) + 1,
        icon: record.categoryIcon,
        tint: record.categoryTint,
      });
    }
    byName.set(key, entry);
  }

  return [...byName.values()]
    .sort((a, b) =>
      a.total === b.total
        ? a.name.localeCompare(b.name)
        : b.total > a.total
          ? 1
          : -1,
    )
    .map(({ name, total, count, categories }) => {
      const usual = [...categories].sort((a, b) => b[1].times - a[1].times)[0];
      return {
        name,
        total: total.toString(),
        count,
        categoryName: usual?.[0] ?? null,
        categoryIcon: usual?.[1].icon ?? null,
        categoryTint: usual?.[1].tint ?? null,
      };
    });
}
