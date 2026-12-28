import { describe, expect, it } from "vitest";

import { dailyBudget, monthRibbon, ribbonHeights } from "./month-ribbon";

const DAYS = [
  { on: "2026-12-01", expense: "1860000" },
  { on: "2026-12-02", expense: "35000" },
  { on: "2026-12-03", expense: "0" },
];

describe("monthRibbon", () => {
  it("takes bills out of the bar and keeps them beside it", () => {
    const [first] = monthRibbon({
      days: DAYS,
      bills: [{ on: "2026-12-01", amount: "1800000" }],
      today: "2026-12-02",
    });
    expect(first).toEqual({
      on: "2026-12-01",
      everyday: "60000",
      bills: "1800000",
      ahead: false,
    });
  });

  it("adds two bills on one day", () => {
    const [, second] = monthRibbon({
      days: DAYS,
      bills: [
        { on: "2026-12-02", amount: "10000" },
        { on: "2026-12-02", amount: "5000" },
      ],
      today: "2026-12-02",
    });
    expect(second).toMatchObject({ everyday: "20000", bills: "15000" });
  });

  it("never draws a day below nothing", () => {
    const [, , third] = monthRibbon({
      days: DAYS,
      bills: [{ on: "2026-12-03", amount: "500" }],
      today: "2026-12-03",
    });
    expect(third!.everyday).toBe("0");
  });

  it("marks the days still to come, and today is not one", () => {
    const ribbon = monthRibbon({ days: DAYS, bills: [], today: "2026-12-02" });
    expect(ribbon.map((day) => day.ahead)).toEqual([false, false, true]);
  });

  it("is empty for a month with no days", () => {
    expect(monthRibbon({ days: [], bills: [], today: "2026-12-02" })).toEqual(
      [],
    );
  });
});

describe("dailyBudget", () => {
  const month = { wholeMonth: true, commitments: 3100000n, days: 31 };

  it("spreads what is left after bills over the whole month", () => {
    expect(dailyBudget({ ...month, budget: 6200000n })).toBe(100000n);
  });

  it("is nothing without a budget, or when bills use it all", () => {
    expect(dailyBudget({ ...month, budget: 0n })).toBeNull();
    expect(dailyBudget({ ...month, budget: 3100000n })).toBeNull();
  });

  it("is nothing when only some categories have a budget", () => {
    expect(
      dailyBudget({ ...month, wholeMonth: false, budget: 6200000n }),
    ).toBeNull();
  });
});

describe("ribbonHeights", () => {
  const ribbon = monthRibbon({ days: DAYS, bills: [], today: "2026-12-03" });

  it("fills the height with the biggest day and keeps a small one visible", () => {
    expect(ribbonHeights(ribbon, null)).toEqual({
      bars: [100, 6, 0],
      line: null,
    });
  });

  it("does not let one huge day flatten the rest", () => {
    const days = Array.from({ length: 10 }, (_, index) => ({
      on: `2026-12-${String(index + 1).padStart(2, "0")}`,
      expense: index === 0 ? "2200000" : "50000",
    }));
    const { bars } = ribbonHeights(
      monthRibbon({ days, bills: [], today: "2026-12-10" }),
      null,
    );
    expect(bars[0]).toBe(100);
    expect(bars[5]).toBe(100);
  });

  it("leaves room above the line when every day is under it", () => {
    const quiet = ribbon.slice(1);
    const { bars, line } = ribbonHeights(quiet, 100000n);
    expect(line).toBe(71);
    expect(bars[0]).toBeLessThan(line!);
  });
});
