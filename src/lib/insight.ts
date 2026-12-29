import type { PeriodKind } from "@/lib/period";

/**
 * The one sentence worth reading before any chart: what most of it was.
 *
 * Pure, so it can be tested: a sentence that is quietly wrong is worse than
 * no sentence. How the whole period compares with the one before is said
 * beside it, by `changeSince`.
 */
export type InsightInput = {
  kind: "expense" | "income";
  periodKind: PeriodKind;
  /** The period still has today in it. */
  running: boolean;
  /** Biggest category this period, or null when nothing was recorded. */
  top: { name: string; total: bigint } | null;
  /** Everything of this kind, this period. */
  total: bigint;
};

const KIND_NAME: Record<PeriodKind, string> = {
  week: "week",
  month: "month",
  year: "year",
  custom: "",
};

/** "this month", or "that month" for one that is over. */
function when(kind: PeriodKind, running: boolean): string {
  if (kind === "custom") return "in these days";
  return `${running ? "this" : "that"} ${KIND_NAME[kind]}`;
}

/** "45%", or "Under 1%" for something small that is still not nothing. */
export function shareText(part: bigint, whole: bigint): string {
  if (whole <= 0n || part <= 0n) return "0%";
  const share = (part * 100n) / whole;
  return share === 0n ? "Under 1%" : `${share}%`;
}

export function describeInsight(input: InsightInput): string {
  const { top, total, kind } = input;
  const verb = kind === "income" ? "received" : "spent";
  const period = when(input.periodKind, input.running);

  if (!top || top.total <= 0n || total <= 0n) {
    return `Nothing ${verb} ${period}.`;
  }

  const share = shareText(top.total, total).toLowerCase();
  const is = input.running ? "is" : "was";
  return kind === "income"
    ? `Most came from ${top.name} ${period}, ${share} of what you received.`
    : `${top.name} ${is} your biggest expense ${period}, ${share} of what you spent.`;
}

/**
 * The change since the period before, in whole percent. Under 5% either way
 * is noise and comes back as 0; null when there is nothing to compare with.
 */
export function changeSince(now: bigint, before: bigint): number | null {
  if (before <= 0n) return null;
  const change = Math.round(Number(((now - before) * 1000n) / before) / 10);
  return Math.abs(change) < 5 ? 0 : change;
}
