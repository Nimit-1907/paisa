import { describe, expect, it } from "vitest";

import { countsOf, describeAdded, describeCounts, readBackup } from "./backup";

const file = (over: object = {}) =>
  JSON.stringify({
    app: "paisa",
    version: 1,
    exported_at: "2026-12-28T10:00:00Z",
    currency: { code: "INR", decimals: 2 },
    tables: { transactions: [{}, {}], accounts: [{}] },
    ...over,
  });

describe("readBackup", () => {
  it("reads a backup", () => {
    const read = readBackup(file());
    expect(read.ok && countsOf(read.backup)).toEqual({
      transactions: 2,
      accounts: 1,
    });
  });

  it("says what is wrong with anything else", () => {
    expect(readBackup("not json")).toEqual({
      ok: false,
      error: "That file is not a Paisa backup.",
    });
    expect(readBackup(file({ app: "other" })).ok).toBe(false);
    const damaged = {
      ok: false,
      error: "That backup is damaged and cannot be read.",
    };
    expect(readBackup(file({ tables: null }))).toEqual(damaged);
    expect(readBackup(file({ currency: undefined }))).toEqual(damaged);
    expect(readBackup(file({ exported_at: "soon" }))).toEqual(damaged);
    expect(readBackup(file({ version: 2 }))).toEqual({
      ok: false,
      error: "That backup is from a newer Paisa. Update the app, then restore.",
    });
  });
});

describe("describeAdded", () => {
  it("is null only when nothing at all came back", () => {
    expect(describeAdded({ transactions: 0, tags: 0 })).toBeNull();
    expect(describeAdded({ debt_movements: 1 })).toBe(
      "1 lent or borrowed entry",
    );
    expect(describeAdded({ transaction_tags: 3 })).toBe("3 items");
  });
});

describe("describeCounts", () => {
  it("names what there is, in words", () => {
    expect(describeCounts({ transactions: 100, accounts: 1 })).toBe(
      "100 records and 1 account",
    );
    expect(
      describeCounts({ transactions: 1, recurring_rules: 2, tags: 3 }),
    ).toBe("1 record, 2 recurring rules and 3 tags");
    expect(describeCounts({ transaction_tags: 4 })).toBe("");
  });
});
