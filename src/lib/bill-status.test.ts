import { describe, expect, it } from "vitest";

import { billStatus, sameBill } from "./bill-status";

const say = (over: Partial<Parameters<typeof billStatus>[0]>) =>
  billStatus({
    amount: 900n,
    people: 3,
    left: 0n,
    same: null,
    paid: 900n,
    share: 300n,
    format: (minor) => `₹${minor}`,
    ...over,
  });

describe("billStatus", () => {
  it("says what it does to you", () => {
    expect(say({}).text).toBe("₹600 owed to you");
    expect(say({ paid: 0n }).text).toBe("You owe ₹300");
    expect(say({ paid: 0n, share: 0n }).text).toBe("You are not in this one");
    expect(say({ share: 900n }).text).toBe("Only you share it");
  });

  it("says first what stops it", () => {
    const same = { note: "Dinner", day: "28 Dec" };
    expect(say({ people: 0, left: 900n, same })).toEqual({
      tone: "warning",
      text: "Pick who it was for",
    });
    expect(say({ left: 50n, same }).text).toBe("₹50 still to split");
    expect(say({ left: -50n, same }).text).toBe("₹50 too much");
    expect(say({ same }).text).toBe("Same as Dinner, 28 Dec?");
    expect(say({ amount: 0n, paid: 0n, share: 0n }).tone).toBe("info");
  });
});

describe("sameBill", () => {
  const bill = (id: string, amount: bigint, spentOn: string) => ({
    id,
    note: id,
    amount,
    spentOn,
  });
  const at = (amount: bigint, spentOn: string) =>
    sameBill(
      [
        bill("far", 900n, "2026-12-30"),
        bill("near", 900n, "2027-01-01"),
        bill("other", 800n, "2026-12-31"),
      ],
      { amount, spentOn },
    )?.id;

  it("finds the nearest within two days, across a year's end", () => {
    expect(at(900n, "2027-01-02")).toBe("near");
    expect(at(900n, "2026-12-30")).toBe("far");
    expect(at(800n, "2026-12-29")).toBe("other");
  });

  it("is not another amount, or three days away", () => {
    expect(at(901n, "2027-01-01")).toBeUndefined();
    expect(at(900n, "2027-01-04")).toBeUndefined();
  });
});
