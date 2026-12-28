import { describe, expect, it } from "vitest";

import { cycleBounds, cycleDayNumber, cycleOf } from "@/lib/cycle";

describe("cycleBounds", () => {
  it("is the calendar month by default", () => {
    expect(cycleBounds(2026, 12)).toEqual({
      startsOn: "2026-12-01",
      endsOn: "2026-12-31",
      days: 31,
    });
    expect(cycleBounds(2026, 2).days).toBe(28);
  });

  it("runs from the start day to the day before it a month later", () => {
    expect(cycleBounds(2026, 12, 20)).toEqual({
      startsOn: "2026-12-20",
      endsOn: "2027-01-19",
      days: 31,
    });
    // January's cycle crosses February: 20 Jan to 19 Feb, 31 days.
    expect(cycleBounds(2027, 1, 20).days).toBe(31);
    // February's: 20 Feb to 19 Mar, 28 days.
    expect(cycleBounds(2027, 2, 20).days).toBe(28);
  });

  it("handles a start on the 28th across February", () => {
    expect(cycleBounds(2027, 1, 28)).toMatchObject({
      startsOn: "2027-01-28",
      endsOn: "2027-02-27",
    });
  });
});

describe("cycleOf", () => {
  it("matches the database: 5 January belongs to December", () => {
    expect(cycleOf("2027-01-05", 20)).toEqual({ year: 2026, month: 12 });
    expect(cycleOf("2026-12-20", 20)).toEqual({ year: 2026, month: 12 });
    expect(cycleOf("2026-12-19", 20)).toEqual({ year: 2026, month: 11 });
  });

  it("is the calendar month by default", () => {
    expect(cycleOf("2026-12-01")).toEqual({ year: 2026, month: 12 });
  });
});

describe("cycleDayNumber", () => {
  it("counts from the start day", () => {
    expect(cycleDayNumber("2026-12-20", 20)).toBe(1);
    expect(cycleDayNumber("2027-01-05", 20)).toBe(17);
    expect(cycleDayNumber("2026-12-28")).toBe(28);
  });
});
