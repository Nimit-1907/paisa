import { describe, expect, it } from "vitest";

import { type DueRule, dueSoon, dueText } from "@/lib/due-soon";

const today = "2026-12-28"; // a Monday

function rule(over: Partial<DueRule>): DueRule {
  return {
    type: "expense",
    amount: "2200000",
    note: "Rent",
    categoryName: "Housing",
    active: true,
    dueOn: "2026-12-29",
    ...over,
  };
}

describe("dueSoon", () => {
  it("is nothing when no expense is due in the next seven days", () => {
    expect(dueSoon([rule({ dueOn: "2027-01-05" })], today)).toBeNull();
    expect(dueSoon([rule({ active: false })], today)).toBeNull();
    expect(dueSoon([rule({ type: "income" })], today)).toBeNull();
    expect(dueSoon([rule({ type: "transfer" })], today)).toBeNull();
    expect(dueSoon([rule({ dueOn: null })], today)).toBeNull();
  });

  it("counts and adds up what is due, by the last date", () => {
    expect(
      dueSoon(
        [
          rule({}),
          rule({ note: "Jio", amount: "79900", dueOn: "2026-12-30" }),
          rule({ note: "Later", dueOn: "2027-01-05" }),
        ],
        today,
      ),
    ).toEqual({ count: 2, total: "2279900", by: "2026-12-30", only: null });
  });

  it("names a single bill, falling back to its category", () => {
    expect(dueSoon([rule({})], today)?.only).toBe("Rent");
    expect(dueSoon([rule({ note: null })], today)?.only).toBe("Housing");
  });
});

describe("dueText", () => {
  it("names one bill and when", () => {
    expect(dueText(dueSoon([rule({})], today)!, today)).toBe(
      "Rent due tomorrow",
    );
    expect(dueText(dueSoon([rule({ dueOn: today })], today)!, today)).toBe(
      "Rent due today",
    );
  });

  it("counts several, by the weekday of the last", () => {
    const soon = dueSoon(
      [rule({}), rule({ note: "Jio", dueOn: "2026-12-30" })],
      today,
    )!;
    expect(dueText(soon, today)).toBe("2 bills due by Wed");
  });

  it("does not call a week from today by today's own weekday", () => {
    const soon = dueSoon([rule({ dueOn: "2027-01-04" })], today)!;
    expect(dueText(soon, today)).toBe("Rent due next Mon");
  });
});
