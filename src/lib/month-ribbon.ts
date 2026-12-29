/**
 * The month as a row of bars: what each day cost, bills set apart.
 *
 * Rent on the 1st would flatten every other bar, and it is not a choice
 * anybody made that day. So what a recurring rule posted is counted as a
 * bill and marked, and the bar is what is left: the everyday spending the
 * daily budget is about. The same line `budget-pace.ts` draws.
 */
export type RibbonDay = {
  on: string;
  /** Minor units as text: the props cross to a client component. */
  everyday: string;
  bills: string;
  /** A bill was paid on this day, or is due on it. */
  due: boolean;
  /** Not lived yet, on the running month. */
  ahead: boolean;
};

export function monthRibbon({
  days,
  bills,
  dueOn = [],
  today,
}: {
  days: readonly { on: string; expense: string }[];
  bills: readonly { on: string; amount: string }[];
  /** The days bills are still to come. */
  dueOn?: readonly string[];
  today: string;
}): RibbonDay[] {
  const billsOn = new Map<string, bigint>();
  for (const bill of bills) {
    billsOn.set(bill.on, (billsOn.get(bill.on) ?? 0n) + BigInt(bill.amount));
  }

  return days.map((day) => {
    const posted = billsOn.get(day.on) ?? 0n;
    const everyday = BigInt(day.expense) - posted;
    return {
      on: day.on,
      everyday: (everyday > 0n ? everyday : 0n).toString(),
      bills: posted.toString(),
      due: posted > 0n || dueOn.includes(day.on),
      ahead: day.on > today,
    };
  });
}

/** How tall an ordinary day may get. A cut bar goes on to the top. */
const FULL = 82;
/** A day that cost nothing, or is still to come: a mark, not a gap. */
const REST = 5;

/**
 * Bar heights as percents, and which days are cut short.
 *
 * The scale is set by an ordinary day, the median of the days that cost
 * anything, not by the biggest: rent typed in by hand is no rule's bill, and
 * one such day would press the other thirty flat. A day past the scale is
 * drawn to the top with a break in it, so it never passes for one that fits.
 *
 * `line` is what a day may still cost, and is left out when no day comes
 * near it: making room for it would flatten the bars it is there to judge.
 */
export function ribbonHeights(
  ribbon: readonly RibbonDay[],
  line: bigint | null,
): { bars: { height: number; cut: boolean }[]; line: number | null } {
  const values = ribbon.map((day) => (day.ahead ? 0 : Number(day.everyday)));
  const spent = values.filter((value) => value > 0).sort((a, b) => a - b);
  const middle = spent[Math.floor(spent.length / 2)] ?? 0;
  const safe = line === null ? 0 : Number(line);
  const top = Math.max(
    1,
    Math.min(
      spent.at(-1) ?? 0,
      Math.max(middle * 5, Math.min(safe * 1.7, middle * 8)),
    ),
  );
  return {
    bars: values.map((value) =>
      value > top
        ? { height: 100, cut: true }
        : { height: Math.max(REST, (value / top) * FULL), cut: false },
    ),
    line: safe > 0 && safe <= top ? (safe / top) * FULL : null,
  };
}
