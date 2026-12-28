import { describe, expect, it } from "vitest";

import { countFilters } from "./filter-summary";

describe("countFilters", () => {
  it("counts a date range as one filter", () => {
    expect(countFilters({ from: "2026-11-16", to: "2026-11-16" })).toBe(1);
  });

  it("counts every other set filter once and ignores empty lists", () => {
    expect(
      countFilters({
        search: "rent",
        types: ["expense"],
        accountIds: [],
        minAmount: "100",
        from: "2026-11-01",
      }),
    ).toBe(4);
  });

  it("is zero with nothing set", () => {
    expect(countFilters({})).toBe(0);
  });
});

describe("countFilters worth", () => {
  it("counts Regretted as one filter", () => {
    expect(countFilters({ worth: "regret" })).toBe(1);
  });
});
