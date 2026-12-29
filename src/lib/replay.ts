/** What one category came to in one bucket. Minor units as text. */
export type SeriesRow = { on: string; categoryId: string; total: string };

export type Replay = {
  /** The days or months played, first to last, with what each came to. */
  steps: { on: string; amount: number }[];
  /** For each step, what every category had come to by its end. */
  running: Record<string, bigint>[];
};

/**
 * A period played from its start: one step for each day, or month, up to
 * today or the last one with a record on it. The last step is exactly the
 * totals the list shows.
 */
export function buildReplay(
  buckets: string[],
  rows: SeriesRow[],
  today: string,
): Replay {
  const byBucket = new Map<string, SeriesRow[]>();
  for (const row of rows) {
    byBucket.set(row.on, [...(byBucket.get(row.on) ?? []), row]);
  }
  const first = buckets.findIndex((on) => byBucket.has(on));
  const last = buckets.findLastIndex((on) => on <= today || byBucket.has(on));
  if (first < 0) return { steps: [], running: [] };

  const so: Record<string, bigint> = {};
  const running: Record<string, bigint>[] = [];
  // Nothing happens before the first record, so it starts there.
  const steps = buckets.slice(first, last + 1).map((on) => {
    let amount = 0n;
    for (const row of byBucket.get(on) ?? []) {
      const total = BigInt(row.total);
      so[row.categoryId] = (so[row.categoryId] ?? 0n) + total;
      amount += total;
    }
    running.push({ ...so });
    return { on, amount: Number(amount) };
  });
  return { steps, running };
}

/**
 * Every category's figure at a place between steps, largest first. 3.4 is
 * 40% of the way through the fourth step's spending.
 */
export function replayAt(
  { running }: Replay,
  ids: string[],
  at: number,
): { id: string; amount: bigint }[] {
  const place = Math.max(0, Math.min(running.length, at));
  const step = Math.max(0, Math.ceil(place) - 1);
  const part = BigInt(Math.round((place - step) * 1000));
  return ids
    .map((id, index) => {
      const before = running[step - 1]?.[id] ?? 0n;
      const after = running[step]?.[id] ?? 0n;
      return { id, index, amount: before + ((after - before) * part) / 1000n };
    })
    .sort((a, b) =>
      a.amount === b.amount ? a.index - b.index : a.amount > b.amount ? -1 : 1,
    )
    .map(({ id, amount }) => ({ id, amount }));
}
