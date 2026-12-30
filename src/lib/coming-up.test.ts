import { describe, expect, it } from "vitest";

import { billsStillDue } from "@/lib/budget-pace";
import { comingUp } from "@/lib/coming-up";
import { dayName } from "@/lib/day-name";
import { type DueRule, dueSoon } from "@/lib/due-soon";
import type { RecurringRule } from "@/lib/recurring-rule";

const rule = (over: Partial<RecurringRule>): RecurringRule => ({
  id: "r1",
  type: "expense",
  amount: "184000",
  note: "Electricity",
  accountId: "a",
  accountName: "Bank",
  toAccountId: null,
  toAccountName: null,
  categoryId: "c",
  categoryName: "Bills",
  categoryIcon: null,
  categoryTint: null,
  frequency: "monthly",
  interval: 1,
  startDate: "2026-01-20",
  anchorDay: 20,
  endDate: null,
  nextRunOn: "2026-12-20",
  lastRunOn: null,
  skippedDates: [],
  active: true,
  dueOn: "2026-12-20",
  recordCount: 0,
  ...over,
});
const weekly = rule({
  id: "w",
  note: "Metro",
  amount: "50000",
  frequency: "weekly",
  startDate: "2026-12-05",
  anchorDay: null,
  nextRunOn: "2026-12-19",
  dueOn: "2026-12-19",
});
const month = { others: [], today: "2026-12-18", endsOn: "2026-12-31" };

describe("comingUp", () => {
  it("adds up to what the budget sets aside, a weekly bill included", () => {
    const rules = [rule({}), weekly];
    const { bills, total } = comingUp({ ...month, rules });
    expect(bills.map((bill) => [bill.title, bill.on, bill.times])).toEqual([
      ["Metro", "2026-12-19", 2],
      ["Electricity", "2026-12-20", 1],
    ]);
    expect(total).toBe(billsStillDue(rules, month.endsOn).toString());
  });

  it("has every bill Activity calls due soon, past the month's end too", () => {
    const others: (DueRule & { href: string })[] = [
      {
        type: "expense",
        amount: "621000",
        note: "Card bill",
        categoryName: null,
        active: true,
        dueOn: "2027-01-02",
        href: "/accounts/c",
      },
    ];
    const rules = [
      rule({
        anchorDay: 3,
        startDate: "2026-01-03",
        nextRunOn: "2027-01-03",
        dueOn: "2027-01-03",
      }),
      weekly,
    ];
    const today = "2026-12-29";
    const soon = dueSoon([...rules, ...others], today)!;
    const { bills } = comingUp({ ...month, today, rules, others });
    expect(bills.length).toBeGreaterThanOrEqual(soon.count);
    expect(bills.find((bill) => bill.title === "Card bill")).toMatchObject({
      rule: null,
      href: "/accounts/c",
    });
  });

  it("leaves out money in, transfers, paused rules and next month", () => {
    const rules = [
      rule({ type: "income" }),
      rule({ type: "transfer" }),
      rule({ active: false }),
      rule({ dueOn: null }),
      rule({ nextRunOn: "2027-01-20", dueOn: "2027-01-20" }),
    ];
    expect(comingUp({ ...month, rules })).toEqual({
      bills: [],
      total: "0",
      later: "0",
      days: [],
    });
  });

  it("keeps what falls after the month ends out of this month's total", () => {
    const today = "2026-12-29";
    const metro = { nextRunOn: "2026-12-31", dueOn: "2026-12-31" };
    const rent = { nextRunOn: "2027-01-03", dueOn: "2027-01-03" };
    const rules = [
      rule({ ...weekly, ...metro, startDate: "2026-12-31" }),
      rule({ id: "rent", amount: "2200000", ...rent, anchorDay: 3 }),
    ];
    const { bills, total, later } = comingUp({ ...month, today, rules });
    expect(bills).toHaveLength(2);
    expect(total).toBe("50000");
    expect(total).toBe(billsStillDue(rules, month.endsOn).toString());
    expect(later).toBe("2200000");
  });

  it("splits a weekly bill that falls on both sides of the month's end", () => {
    const metro = { ...weekly, nextRunOn: "2026-12-29", dueOn: "2026-12-29" };
    const rules = [rule({ ...metro, startDate: "2026-12-29" })];
    const { bills, total, later } = comingUp({
      ...month,
      today: "2026-12-29",
      rules,
    });
    expect(bills.map((bill) => bill.times)).toEqual([1]);
    expect(total).toBe("50000");
    expect(later).toBe("50000");
  });

  it("marks each day a bill falls on for the ribbon", () => {
    expect(comingUp({ ...month, rules: [weekly] }).days).toEqual([
      "2026-12-19",
      "2026-12-26",
    ]);
  });
});

describe("dayName", () => {
  it("says the near days in words and the rest as a date", () => {
    const say = (day: string) => dayName(day, "2026-12-18");
    expect(say("2026-12-18")).toBe("Today");
    expect(say("2026-12-17")).toBe("Yesterday");
    expect(say("2026-12-19")).toBe("Tomorrow");
    expect(say("2026-12-20")).toBe("Sun 20 Dec");
  });
});
