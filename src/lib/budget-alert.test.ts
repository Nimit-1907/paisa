import { describe, expect, it } from "vitest";

import { budgetAlert } from "@/lib/budget-alert";

const money = { symbol: "₹", decimals: 2 };
const base = { category: "Food", budget: 600000n, daysLeft: 3, money };

describe("budgetAlert", () => {
  it("says so on the save that crosses 80%", () => {
    expect(budgetAlert({ ...base, spentAfter: 504000n, amount: 42000n })).toBe(
      "Food is at 84% of its ₹6,000 budget. ₹960 left, ₹320 a day.",
    );
  });

  it("stays quiet on the saves after that", () => {
    expect(
      budgetAlert({ ...base, spentAfter: 510000n, amount: 6000n }),
    ).toBeNull();
  });

  it("says so on the save that goes over", () => {
    expect(budgetAlert({ ...base, spentAfter: 640000n, amount: 50000n })).toBe(
      "Food is over its ₹6,000 budget by ₹400.",
    );
  });

  it("goes straight to over when one save jumps both lines", () => {
    expect(budgetAlert({ ...base, spentAfter: 700000n, amount: 400000n })).toBe(
      "Food is over its ₹6,000 budget by ₹1,000.",
    );
  });

  it("stays quiet once already over", () => {
    expect(
      budgetAlert({ ...base, spentAfter: 710000n, amount: 10000n }),
    ).toBeNull();
  });

  it("leaves out the per-day figure for a month that is over", () => {
    expect(
      budgetAlert({
        ...base,
        daysLeft: null,
        spentAfter: 504000n,
        amount: 42000n,
      }),
    ).toBe("Food is at 84% of its ₹6,000 budget. ₹960 left.");
  });

  it("says so once when a budget rolled down to nothing is spent from", () => {
    expect(
      budgetAlert({ ...base, budget: 0n, spentAfter: 42000n, amount: 42000n }),
    ).toBe(
      "Food has nothing left this month after earlier overspending. This puts it ₹420 over.",
    );
  });

  it("is quiet with no budget", () => {
    expect(
      budgetAlert({ ...base, budget: 0n, spentAfter: 504000n, amount: 42000n }),
    ).toBeNull();
  });
});
