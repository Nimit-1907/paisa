import { describe, expect, it } from "vitest";

import { dateOf, monthDays, spentByDay } from "@/lib/budget-days";
import { projectMonth } from "@/lib/budget-pace";
import type { RecurringRule } from "@/lib/recurring-rule";

const rent = {
  type: "expense",
  active: true,
  amount: "300000",
  categoryId: "home",
  nextRunOn: "2026-12-28",
  frequency: "monthly",
  interval: 1,
  startDate: "2026-01-28",
  anchorDay: 28,
  endDate: null,
  skippedDates: [],
} as unknown as RecurringRule;

const build = (
  today: string,
  more: Partial<Parameters<typeof monthDays>[0]> = {},
) =>
  monthDays({
    year: 2026,
    month: 12,
    startDay: 1,
    today,
    rows: [
      { on: "2026-12-01", categoryId: "home", total: "1800000" },
      { on: "2026-12-02", categoryId: "food", total: "50000" },
      { on: "2026-12-10", categoryId: "food", total: "50000" },
    ],
    recurring: { home: "1800000" },
    rules: [rent],
    ...more,
  });

describe("spentByDay", () => {
  const month = build("2026-12-10");

  it("adds up the days that have been", () => {
    expect(spentByDay(month, "food", 100000n, 1)).toBe(0n);
    expect(spentByDay(month, "food", 100000n, 2)).toBe(50000n);
    expect(spentByDay(month, "food", 100000n, 10)).toBe(100000n);
  });

  it("carries everyday spending on at its pace", () => {
    expect(spentByDay(month, "food", 100000n, 20)).toBe(200000n);
  });

  it("adds a bill on its day, and never treats rent as a habit", () => {
    expect(spentByDay(month, "home", 1800000n, 27)).toBe(1800000n);
    expect(spentByDay(month, "home", 1800000n, 28)).toBe(2100000n);
  });

  it("ends the month where the month's own projection does", () => {
    expect(spentByDay(month, "home", 1800000n, 31)).toBe(
      projectMonth({
        spent: 1800000n,
        recurringSpent: 1800000n,
        billsDue: 300000n,
        daysElapsed: 10,
        daysInMonth: 31,
      }),
    );
  });

  it("leaves a category with nothing on it alone", () => {
    expect(spentByDay(month, "fun", 0n, 31)).toBe(0n);
  });
});

describe("monthDays", () => {
  it("does not look ahead in the first days", () => {
    expect(build("2026-12-02").last).toBe(2);
    expect(build("2026-12-03").last).toBe(31);
  });

  it("counts days from payday", () => {
    const month = build("2026-12-25", {
      startDay: 20,
      rows: [{ on: "2027-01-02", categoryId: "food", total: "700" }],
    });
    expect(month.today).toBe(6);
    expect(dateOf(month, 14)).toBe("2027-01-02");
    expect(month.byCategory.food!.spentOn[13]).toBe("700");
    expect(month.byCategory.home!.bills).toEqual([
      { day: 9, amount: "300000" },
    ]);
  });

  it("puts a late bill on tomorrow", () => {
    const month = build("2026-12-30");
    expect(month.byCategory.home!.bills[0]!.day).toBe(31);
  });
});
