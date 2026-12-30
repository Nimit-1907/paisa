import { expect, it } from "vitest";

import { overspent } from "@/lib/overspent";

const month = {
  income: 10_029_200n,
  expense: 17_381_400n,
  rules: [],
  endsOn: "2026-12-31",
  running: true,
};
const salary = { type: "income", active: true, dueOn: "2026-12-31" } as const;

it("says how much more went out than came in", () => {
  expect(overspent(month)).toBe(7_352_200n);
});

it("says nothing when the money covers it, or none is recorded", () => {
  expect(overspent({ ...month, expense: month.income })).toBeNull();
  expect(overspent({ ...month, income: 0n })).toBeNull();
});

it("waits for a salary still due this month, and only this month", () => {
  expect(overspent({ ...month, rules: [salary] })).toBeNull();
  for (const rule of [
    { ...salary, dueOn: "2027-01-01" },
    { ...salary, active: false },
    { ...salary, type: "expense" as const },
  ]) {
    expect(overspent({ ...month, rules: [rule] })).toBe(7_352_200n);
  }
  // A month that is over has nothing left to wait for.
  expect(overspent({ ...month, rules: [salary], running: false })).toBe(
    7_352_200n,
  );
});
