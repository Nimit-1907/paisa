import { describe, expect, it } from "vitest";

import { balanceWithout, entryStatus } from "./entry-status";

const format = (minor: bigint) =>
  `${minor < 0n ? "−" : ""}₹${(minor < 0n ? -minor : minor) / 100n}`;
const bank = { name: "Bank", balance: 500_00n, owes: false };
const say = (over: Partial<Parameters<typeof entryStatus>[0]>) =>
  entryStatus({
    type: "expense",
    amount: 0n,
    account: bank,
    monthLeft: 300_00n,
    format,
    ...over,
  });

describe("the line under the amount", () => {
  it("says what is left, before and after", () => {
    expect(say({}).text).toBe("₹300 left to spend");
    expect(say({ amount: 50_00n })).toEqual({
      tone: "info",
      text: "₹250 left after this",
    });
  });
  it("warns over budget, but not on the exact limit", () => {
    expect(say({ amount: 300_00n }).tone).toBe("info");
    expect(say({ amount: 400_00n })).toEqual({
      tone: "warning",
      text: "₹100 over budget",
    });
  });
  it("puts an account below zero before the budget", () => {
    expect(say({ amount: 600_00n })).toEqual({
      tone: "warning",
      text: "This takes Bank to −₹100",
    });
  });
  it("does not warn about a card being below zero", () => {
    const card = { name: "Card", balance: -900_00n, owes: true };
    expect(say({ account: card, amount: 10_00n }).text).toBe(
      "₹290 left after this",
    );
  });
  it("talks about the account when there is no limit", () => {
    expect(say({ monthLeft: null }).text).toBe("Bank: ₹500");
    expect(say({ monthLeft: null, amount: 50_00n }).text).toBe(
      "Bank: ₹450 after this",
    );
  });
  it("adds income, and never warns about it", () => {
    expect(say({ type: "income", amount: 900_00n })).toEqual({
      tone: "info",
      text: "Bank: ₹1400 after this",
    });
  });
  it("says when a transfer could not be checked", () => {
    expect(say({ type: "transfer" }).text).toBe("Moves money, spends nothing");
    expect(
      say({ type: "transfer", account: { ...bank, balance: null } }).text,
    ).toBe("Balances could not be checked");
  });
});

describe("a balance without the record being edited", () => {
  const record = {
    type: "expense" as const,
    amount: "10000",
    accountId: "bank",
    toAccountId: null,
  };
  it("puts an expense back, and takes income out", () => {
    expect(balanceWithout(0n, "bank", record)).toBe(100_00n);
    expect(balanceWithout(0n, "bank", { ...record, type: "income" })).toBe(
      -100_00n,
    );
  });
  it("undoes both ends of a transfer", () => {
    const move = { ...record, type: "transfer" as const, toAccountId: "cash" };
    expect(balanceWithout(0n, "bank", move)).toBe(100_00n);
    expect(balanceWithout(150_00n, "cash", move)).toBe(50_00n);
  });
  it("leaves every other account, and a new record, alone", () => {
    expect(balanceWithout(5n, "card", record)).toBe(5n);
    expect(balanceWithout(5n, "bank", null)).toBe(5n);
  });
});
