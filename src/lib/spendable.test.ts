import { describe, expect, it } from "vitest";

import { spendable } from "./spendable";

const account = { archived: false, includeInTotal: true, balance: 0n };

describe("spendable", () => {
  it("adds up what is ticked in, debts included, text or bigint", () => {
    expect(
      spendable([
        { ...account, balance: 50000n },
        { ...account, balance: "-20000" },
      ]),
    ).toEqual({ total: 30000n, count: 2 });
  });

  it("leaves out archived accounts and ones left out of the total", () => {
    expect(
      spendable([
        { ...account, balance: 100n },
        { ...account, balance: 900n, archived: true },
        { ...account, balance: 900n, includeInTotal: false },
      ]),
    ).toEqual({ total: 100n, count: 1 });
  });

  it("is nothing with no accounts", () => {
    expect(spendable([])).toEqual({ total: 0n, count: 0 });
  });
});
