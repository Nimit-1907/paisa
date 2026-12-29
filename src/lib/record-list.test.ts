import { describe, expect, it } from "vitest";

import type { TransactionRow } from "@/lib/queries/transactions";

import { belongs, groupByDay, mergeRows } from "./record-list";

const row = (over: Partial<TransactionRow>): TransactionRow =>
  ({
    id: "a",
    type: "expense",
    amount: "10000",
    occurredAt: "2026-12-10T06:00:00.000Z",
    accountId: "cash",
    toAccountId: null,
    categoryId: "food",
    ...over,
  }) as TransactionRow;

const IST = "Asia/Kolkata";
const december = {
  from: "2026-12-01",
  to: "2026-12-31",
  timeZone: IST,
  filters: {},
};

describe("belongs", () => {
  it("keeps a record of today out of a month that is over", () => {
    expect(belongs(row({}), december)).toBe(true);
    expect(
      belongs(row({}), { ...december, from: "2026-11-01", to: "2026-11-30" }),
    ).toBe(false);
  });

  it("goes by the day where the user is, not by UTC", () => {
    // Already the 1st of January in Kolkata.
    const late = row({ occurredAt: "2026-12-31T19:00:00.000Z" });
    expect(belongs(late, december)).toBe(false);
  });

  it("has no end where the range has none", () => {
    expect(belongs(row({}), { ...december, from: "", to: "" })).toBe(true);
  });

  it("follows the type, the account and the category chosen", () => {
    const only = (filters: object) =>
      belongs(row({}), { ...december, filters });
    expect(only({ types: ["income"] })).toBe(false);
    expect(only({ accountIds: ["bank"] })).toBe(false);
    expect(only({ categoryIds: ["rent"] })).toBe(false);
    expect(only({ types: ["expense"], accountIds: ["cash"] })).toBe(true);
  });

  it("finds a transfer by either of its accounts", () => {
    expect(
      belongs(row({ type: "transfer", toAccountId: "bank" }), {
        ...december,
        filters: { accountIds: ["bank"] },
      }),
    ).toBe(true);
  });

  it("leaves a search, a tag or an amount to the server", () => {
    expect(
      belongs(row({}), { ...december, filters: { search: "chai" } }),
    ).toBeNull();
  });
});

describe("mergeRows", () => {
  it("takes the newer copy, drops the deleted, and sorts newest first", () => {
    const merged = mergeRows(
      [row({ id: "a", amount: "2" })],
      [
        row({ id: "a", amount: "1" }),
        row({ id: "b", occurredAt: "2026-12-11T06:00:00.000Z" }),
        row({ id: "c" }),
      ],
      new Set(["c"]),
    );
    expect(merged.map((each) => each.id)).toEqual(["b", "a"]);
    expect(merged[1]!.amount).toBe("2");
  });
});

describe("groupByDay", () => {
  it("puts rows under the local day, named the way people say it", () => {
    const groups = groupByDay(
      [
        row({ id: "a", occurredAt: "2026-12-10T19:00:00.000Z" }),
        row({ id: "b" }),
      ],
      IST,
      "2026-12-11",
    );
    expect(groups.map((group) => [group.key, group.label])).toEqual([
      ["2026-12-11", "Today"],
      ["2026-12-10", "Yesterday"],
    ]);
  });
});
