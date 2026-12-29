import { describe, expect, it } from "vitest";

import { barHeights, daysBetween, sumByDay } from "./day-bars";

describe("sumByDay", () => {
  it("adds up each kind on its own, in all and by day", () => {
    const sums = sumByDay([
      { type: "expense", amount: 100n, on: "2026-12-01" },
      { type: "expense", amount: 50n, on: "2026-12-01" },
      { type: "income", amount: 900n, on: "2026-12-02" },
      { type: "transfer", amount: 30n, on: "2026-12-01" },
    ]);
    expect(sums.totals).toEqual({
      expense: "150",
      income: "900",
      transfer: "30",
    });
    expect(sums.counts).toEqual({ expense: 2, income: 1, transfer: 1 });
    expect(sums.days["2026-12-01"]).toEqual({
      expense: "150",
      income: "0",
      transfer: "30",
    });
  });
});

describe("daysBetween", () => {
  it("runs over the end of a month, both ends included", () => {
    expect(daysBetween("2026-12-30", "2027-01-02")).toEqual([
      "2026-12-30",
      "2026-12-31",
      "2027-01-01",
      "2027-01-02",
    ]);
  });
});

describe("barHeights", () => {
  it("cuts a day far past the ordinary, and says so", () => {
    const bars = barHeights([100, 100, 0, 5000]);
    expect(bars[3]).toEqual({ height: 100, cut: true });
    expect(bars[0]).toEqual({ height: 20, cut: false });
    expect(bars[2]).toEqual({ height: 0, cut: false });
  });

  it("keeps the smallest day a bar, and an empty month flat", () => {
    expect(barHeights([1, 400])[0]!.height).toBe(12);
    expect(barHeights([0, 0])).toEqual([
      { height: 0, cut: false },
      { height: 0, cut: false },
    ]);
  });
});
