import { describe, expect, it } from "vitest";

import { billsStillDue, projectMonth, safePerDay } from "@/lib/budget-pace";

const rule = {
  type: "expense" as const,
  active: true,
  amount: "64900",
  categoryId: "c-ent",
  nextRunOn: "2026-12-10",
  frequency: "monthly" as const,
  interval: 1,
  startDate: "2026-10-10",
  anchorDay: 10,
  endDate: null,
  skippedDates: [] as string[],
};

describe("billsStillDue", () => {
  it("counts what each active expense rule takes before the month ends", () => {
    expect(billsStillDue([rule], "2026-12-31")).toBe(64900n);
    // A weekly rule from the 22nd: the 22nd and the 29th.
    expect(
      billsStillDue(
        [
          {
            ...rule,
            amount: "25000",
            frequency: "weekly",
            startDate: "2026-12-01",
            nextRunOn: "2026-12-22",
            anchorDay: null,
          },
        ],
        "2026-12-31",
      ),
    ).toBe(50000n);
  });

  it("leaves out income, paused rules, ones due next month and other categories", () => {
    expect(billsStillDue([{ ...rule, type: "income" }], "2026-12-31")).toBe(0n);
    expect(billsStillDue([{ ...rule, active: false }], "2026-12-31")).toBe(0n);
    expect(
      billsStillDue([{ ...rule, nextRunOn: "2027-01-10" }], "2026-12-31"),
    ).toBe(0n);
    expect(billsStillDue([rule], "2026-12-31", new Set(["c-food"]))).toBe(0n);
    expect(billsStillDue([rule], "2026-12-31", new Set(["c-ent"]))).toBe(
      64900n,
    );
  });
});

describe("safePerDay", () => {
  it("sets the bills aside before dividing", () => {
    expect(safePerDay({ left: 682000n, billsDue: 210000n, daysLeft: 4 })).toBe(
      118000n,
    );
  });

  it("is zero when the bills take everything, and null when the month is over", () => {
    expect(safePerDay({ left: 100000n, billsDue: 210000n, daysLeft: 4 })).toBe(
      0n,
    );
    expect(safePerDay({ left: 100000n, billsDue: 0n, daysLeft: 0 })).toBeNull();
  });
});

describe("projectMonth", () => {
  it("carries everyday spending forward and adds the bills once", () => {
    // 10 days in: ₹22,000 rent (a bill) and ₹5,000 everyday, ₹649 still due.
    expect(
      projectMonth({
        spent: 2700000n,
        recurringSpent: 2200000n,
        billsDue: 64900n,
        daysElapsed: 10,
        daysInMonth: 31,
      }),
    ).toBe(2700000n + 50000n * 21n + 64900n);
  });

  it("waits for a few days before guessing", () => {
    expect(
      projectMonth({
        spent: 100000n,
        recurringSpent: 0n,
        billsDue: 0n,
        daysElapsed: 2,
        daysInMonth: 31,
      }),
    ).toBeNull();
  });
});
