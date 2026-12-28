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
  /** Not lived yet, on the running month. */
  ahead: boolean;
};

export function monthRibbon({
  days,
  bills,
  today,
}: {
  days: readonly { on: string; expense: string }[];
  bills: readonly { on: string; amount: string }[];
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
      ahead: day.on > today,
    };
  });
}

/**
 * What a day may cost and still end the month inside the budget, once the
 * bills are set aside. Null when there is no budget to speak of, or when
 * the bills alone use it up: a line at zero would call every day too much.
 *
 * Null too when only some categories have a budget. The bars hold spending
 * in every category, and a line drawn from Food alone would put an ordinary
 * day of anything else far over it.
 */
export function dailyBudget({
  wholeMonth,
  budget,
  commitments,
  days,
}: {
  /** The budget is a limit on the month, not a sum of category budgets. */
  wholeMonth: boolean;
  budget: bigint;
  /** Bills posted this month plus the ones still due. */
  commitments: bigint;
  days: number;
}): bigint | null {
  if (!wholeMonth || budget <= 0n || days <= 0) return null;
  const free = budget - commitments;
  return free > 0n ? free / BigInt(days) : null;
}

/**
 * Bar heights as whole percents.
 *
 * The scale is an ordinary busy day, the 85th percentile of the days that
 * cost anything, not the single biggest: rent typed in by hand is no rule's
 * bill, and one such day would press the other thirty flat. It is drawn at
 * full height instead.
 */
export function ribbonHeights(
  ribbon: readonly RibbonDay[],
  line: bigint | null,
): { bars: number[]; line: number | null } {
  const values = ribbon.map((day) => Number(day.everyday));
  const spent = values.filter((value) => value > 0).sort((a, b) => a - b);
  const ordinary =
    spent[Math.min(Math.floor(spent.length * 0.85), spent.length - 1)] ?? 1;
  const top = Math.max(1, ordinary, line === null ? 0 : Number(line) * 1.4);
  return {
    bars: values.map((value) =>
      value > 0 ? Math.min(100, Math.max(6, Math.round((value / top) * 100))) : 0,
    ),
    line: line === null ? null : Math.round((Number(line) / top) * 100),
  };
}
