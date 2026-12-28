import { describe, expect, it } from "vitest";

import { rangePresets } from "./filter-dates";

describe("rangePresets", () => {
  it("offers the spans people ask about, none ending after today", () => {
    expect(rangePresets("2026-12-28")).toEqual([
      { label: "Last 7 days", from: "2026-12-22", to: "2026-12-28" },
      { label: "This month", from: "2026-12-01", to: "2026-12-28" },
      { label: "Last month", from: "2026-11-01", to: "2026-11-30" },
      { label: "Last 3 months", from: "2026-10-01", to: "2026-12-28" },
      { label: "This year", from: "2026-01-01", to: "2026-12-28" },
    ]);
  });

  it("reaches back across a year end", () => {
    const presets = rangePresets("2027-01-05");
    expect(presets.find((p) => p.label === "Last month")).toEqual({
      label: "Last month",
      from: "2026-12-01",
      to: "2026-12-31",
    });
    expect(presets.find((p) => p.label === "Last 3 months")?.from).toBe(
      "2026-11-01",
    );
  });

  it("ends last month on February's last day", () => {
    expect(
      rangePresets("2026-03-10").find((p) => p.label === "Last month")?.to,
    ).toBe("2026-02-28");
  });
});
