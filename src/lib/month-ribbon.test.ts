import { describe, expect, it } from "vitest";

import { monthRibbon, ribbonHeights } from "./month-ribbon";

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
      due: true,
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

describe("a bill's dot", () => {
  it("marks a day a bill is still to come on", () => {
    const ribbon = monthRibbon({
      days: DAYS,
      bills: [],
      dueOn: ["2026-12-03"],
      today: "2026-12-02",
    });
    expect(ribbon.map((day) => day.due)).toEqual([false, false, true]);
  });
});

describe("ribbonHeights", () => {
  /** One bar for each amount, all of them lived. */
  const month = (...amounts: number[]) =>
    amounts.map((amount, index) => ({
      on: `2026-12-${String(index + 1).padStart(2, "0")}`,
      everyday: String(amount),
      bills: "0",
      due: false,
      ahead: false,
    }));

  it("cuts one huge day instead of flattening the rest", () => {
    const { bars } = ribbonHeights(month(2200000, 50000, 40000, 50000), null);
    expect(bars[0]).toEqual({ height: 100, cut: true });
    expect(bars[1]!.height).toBeGreaterThan(15);
    expect(bars[1]!.cut).toBe(false);
  });

  it("never draws a day that fits as tall as one that does not", () => {
    const { bars } = ribbonHeights(month(50000, 40000), null);
    expect(bars.every((bar) => !bar.cut && bar.height < 100)).toBe(true);
  });

  it("leaves a mark for a day that cost nothing", () => {
    expect(ribbonHeights(month(0, 50000), null).bars[0]!.height).toBe(5);
    expect(ribbonHeights(month(0, 0), null).bars[0]!.height).toBe(5);
  });

  it("draws the daily line on the bars' own scale", () => {
    const { bars, line } = ribbonHeights(month(100000, 60000), 100000n);
    expect(line).toBeCloseTo(bars[0]!.height);
  });

  it("leaves the line out when no day comes near it", () => {
    expect(ribbonHeights(month(5000, 4000), 500000n).line).toBeNull();
    expect(ribbonHeights(month(), 500000n).line).toBeNull();
  });
});
