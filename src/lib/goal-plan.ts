import { dateFormat } from "@/lib/date-format";

/** How far ahead "at this rate" is worth naming a month: 50 years. */
export const REACHED_BY_HORIZON_MONTHS = 600;

const MONTH_YEAR = dateFormat({
  timeZone: "UTC",
  month: "short",
  year: "numeric",
});

/** "Jun 2027" from `yyyy-mm` or `yyyy-mm-dd`: the one way a goal's month is named. */
export function goalMonthLabel(day: string): string {
  return MONTH_YEAR.format(new Date(`${day.slice(0, 7)}-01T00:00:00Z`));
}

/**
 * What a goal with a target date asks of each month.
 *
 * Amounts are minor units as numbers, like the rest of the investments
 * module. Months are counted from this month to the target's month, the
 * target's own month included: a goal due in June, looked at in December,
 * has seven months of putting money in left.
 */
export type GoalPlan =
  | { status: "reached" }
  | { status: "overdue"; left: number }
  | {
      status: "on-track" | "behind";
      monthsLeft: number;
      /** What each month needs from now to reach it in time. */
      needed: number;
      /** What goes in each month now. */
      monthly: number;
      /** How far short each month falls; 0 on track. */
      shortBy: number;
      /**
       * `yyyy-mm` the target is reached at the present rate; null when
       * nothing goes in, or when it is further off than the horizon.
       */
      reachedBy: string | null;
      /** Something goes in, but too little to name a month within 50 years. */
      farOff: boolean;
    };

function monthIndex(day: string): number {
  return Number(day.slice(0, 4)) * 12 + Number(day.slice(5, 7)) - 1;
}

function monthOf(index: number): string {
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}

export function goalPlan({
  target,
  saved,
  monthly,
  today,
  targetDate,
  unit = 100,
}: {
  target: number;
  saved: number;
  monthly: number;
  /** `yyyy-mm-dd`. */
  today: string;
  /** `yyyy-mm-dd`. */
  targetDate: string;
  /**
   * Minor units in one whole unit of the currency (100 for ₹). The screen
   * shows whole amounts, so the comparison is made in them too: a goal is
   * never "behind by ₹0".
   */
  unit?: number;
}): GoalPlan {
  const left = Math.max(0, target - saved);
  if (left === 0) return { status: "reached" };

  const monthsLeft = monthIndex(targetDate) - monthIndex(today) + 1;
  if (targetDate < today || monthsLeft <= 0) return { status: "overdue", left };

  // Rounded up to a whole unit: the last paisa still has to be put in.
  const needed = Math.ceil(left / monthsLeft / unit) * unit;
  const inflow = Math.round(monthly / unit) * unit;
  const shortBy = Math.max(0, needed - inflow);
  const monthsToGo = monthly > 0 ? Math.ceil(left / monthly) : null;
  const farOff = monthsToGo !== null && monthsToGo > REACHED_BY_HORIZON_MONTHS;
  const reachedBy =
    monthsToGo !== null && !farOff
      ? monthOf(monthIndex(today) + monthsToGo - 1)
      : null;

  return {
    status: shortBy === 0 ? "on-track" : "behind",
    monthsLeft,
    needed,
    monthly,
    shortBy,
    reachedBy,
    farOff,
  };
}
