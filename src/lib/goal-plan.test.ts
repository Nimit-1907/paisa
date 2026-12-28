import { describe, expect, it } from "vitest";

import { goalPlan } from "@/lib/goal-plan";

// ₹1,20,000 by June 2027, ₹78,000 saved, looked at on 28 Dec 2026: seven
// months (Dec to Jun) for ₹42,000 is ₹6,000 a month.
const base = {
  target: 12_000_000,
  saved: 7_800_000,
  today: "2026-12-28",
  targetDate: "2027-06-30",
};

describe("goalPlan", () => {
  it("is on track when the monthly inflow covers what is needed", () => {
    expect(goalPlan({ ...base, monthly: 700_000 })).toEqual({
      status: "on-track",
      monthsLeft: 7,
      needed: 600_000,
      monthly: 700_000,
      shortBy: 0,
      reachedBy: "2027-05",
      farOff: false,
    });
  });

  it("says how far behind, and when it would be reached instead", () => {
    const plan = goalPlan({ ...base, monthly: 500_000 });
    expect(plan).toMatchObject({
      status: "behind",
      needed: 600_000,
      shortBy: 100_000,
      reachedBy: "2027-08",
    });
  });

  it("never reaches it with nothing going in", () => {
    expect(goalPlan({ ...base, monthly: 0 })).toMatchObject({
      status: "behind",
      reachedBy: null,
    });
  });

  it("names no month further off than fifty years", () => {
    expect(
      goalPlan({ ...base, target: 1_000_000_000, monthly: 10_000 }),
    ).toMatchObject({ status: "behind", reachedBy: null, farOff: true });
  });

  it("names a month as Jun 2027", async () => {
    const { goalMonthLabel } = await import("@/lib/goal-plan");
    expect(goalMonthLabel("2027-06-30")).toBe("Jun 2027");
    expect(goalMonthLabel("2027-06")).toBe("Jun 2027");
  });

  it("compares whole amounts, as they are shown", () => {
    // ₹42,002 over seven months is ₹6,000.29: ₹6,001 a month, and ₹6,000
    // going in is behind by ₹1, never by ₹0.
    expect(
      goalPlan({ ...base, saved: 7_799_800, monthly: 600_000 }),
    ).toMatchObject({ status: "behind", needed: 600_100, shortBy: 100 });
    expect(
      goalPlan({ ...base, saved: 7_799_800, monthly: 600_100 }),
    ).toMatchObject({ status: "on-track", shortBy: 0 });
  });

  it("is reached once the target is met, whatever the date", () => {
    expect(goalPlan({ ...base, saved: 12_000_000, monthly: 0 })).toEqual({
      status: "reached",
    });
  });

  it("is overdue once the date has passed with money still to go", () => {
    expect(
      goalPlan({ ...base, targetDate: "2026-11-30", monthly: 500_000 }),
    ).toEqual({ status: "overdue", left: 4_200_000 });
  });

  it("counts this month when the date falls in it", () => {
    expect(
      goalPlan({ ...base, targetDate: "2026-12-31", monthly: 0 }),
    ).toMatchObject({ monthsLeft: 1, needed: 4_200_000 });
  });
});
