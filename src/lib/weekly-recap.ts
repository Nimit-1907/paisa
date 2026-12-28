/**
 * Last week against a usual one: the average of the four weeks before it.
 *
 * Whole percent, and a band of 5% either way called "about the same": a
 * week 2% up is noise, and saying so would make every Monday a verdict.
 * Past double, the percentage stops meaning much and is said in words.
 * Null when there is no usual week yet to compare with.
 */
export function compareWithUsual(
  lastWeek: bigint,
  usual: bigint,
): string | null {
  if (usual <= 0n) return null;
  if (lastWeek > usual * 2n) return "More than double your usual week";

  // Tenths of a percent in BigInt, then rounded: a ratio, not money, so
  // the rounding is the only step that leaves whole numbers.
  const change = Math.round(Number(((lastWeek - usual) * 1000n) / usual) / 10);
  if (Math.abs(change) <= 5) return "About the same as your usual week";
  return change < 0
    ? `${-change}% less than your usual week`
    : `${change}% more than your usual week`;
}
