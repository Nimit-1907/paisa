import { describe, expect, it } from "vitest";

import { nextDueDate } from "@/lib/card-due";

describe("nextDueDate", () => {
  it("is this month when the day has not passed, today included", () => {
    expect(nextDueDate(2, "2026-12-01")).toBe("2026-12-02");
    expect(nextDueDate(28, "2026-12-28")).toBe("2026-12-28");
  });

  it("is next month once it has, across a new year", () => {
    expect(nextDueDate(2, "2026-12-28")).toBe("2027-01-02");
  });

  it("lands on the last day of a short month", () => {
    expect(nextDueDate(31, "2027-02-10")).toBe("2027-02-28");
    expect(nextDueDate(31, "2027-01-31")).toBe("2027-01-31");
  });
});
