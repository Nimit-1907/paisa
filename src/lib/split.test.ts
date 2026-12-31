import { describe, expect, it } from "vitest";

import {
  equalShares,
  owedBetween,
  splitOrder,
  suggestPayments,
} from "@/lib/split";

describe("equalShares", () => {
  it("hands the odd paise to the first people", () => {
    expect(equalShares(1000n, 3)).toEqual([334n, 333n, 333n]);
    expect(equalShares(1001n, 3)).toEqual([334n, 334n, 333n]);
  });

  it("adds back up to the bill", () => {
    const shares = equalShares(98765n, 7);
    expect(shares.reduce((sum, share) => sum + share, 0n)).toBe(98765n);
  });

  it("has nothing to split between nobody", () => {
    expect(equalShares(500n, 0)).toEqual([]);
  });
});

describe("splitOrder", () => {
  it("is the same whoever asks", () => {
    expect(splitOrder(["c", "a", "b"], 1000n, "2026-12-20")).toEqual(
      splitOrder(["b", "c", "a"], 1000n, "2026-12-20"),
    );
  });

  it("keeps everyone, once", () => {
    const ids = ["d", "a", "c", "b"];
    expect(splitOrder(ids, 1001n, "2026-12-20").sort()).toEqual([
      "a",
      "b",
      "c",
      "d",
    ]);
    expect(splitOrder([], 1001n, "2026-12-20")).toEqual([]);
  });

  it("shares the odd paise around over a trip", () => {
    const extra: Record<string, number> = { a: 0, b: 0, c: 0 };
    for (let day = 1; day <= 30; day += 1) {
      const on = `2026-11-${String(day).padStart(2, "0")}`;
      extra[splitOrder(["a", "b", "c"], 10000n, on)[0]] += 1;
    }
    expect(extra).toEqual({ a: 10, b: 10, c: 10 });
  });
});

describe("owedBetween", () => {
  it("is what one owes, up to what the other is due", () => {
    expect(owedBetween(-500n, 800n)).toBe(500n);
    expect(owedBetween(-500n, 300n)).toBe(300n);
  });

  it("is nothing when nothing is owed that way", () => {
    expect(owedBetween(500n, 800n)).toBe(0n);
    expect(owedBetween(-500n, -300n)).toBe(0n);
  });
});

describe("suggestPayments", () => {
  const member = (id: string, net: bigint) => ({ id, name: id, net });

  it("pays the person owed from those who owe", () => {
    expect(
      suggestPayments([
        member("Asha", 60000n),
        member("Ben", -30000n),
        member("Chitra", -30000n),
      ]),
    ).toEqual([
      {
        fromId: "Ben",
        fromName: "Ben",
        toId: "Asha",
        toName: "Asha",
        amount: 30000n,
      },
      {
        fromId: "Chitra",
        fromName: "Chitra",
        toId: "Asha",
        toName: "Asha",
        amount: 30000n,
      },
    ]);
  });

  it("brings every balance to zero", () => {
    const members = [
      member("A", 700n),
      member("B", -250n),
      member("C", 50n),
      member("D", -500n),
      member("E", 0n),
    ];
    const left = new Map(members.map((m) => [m.id, m.net]));
    for (const payment of suggestPayments(members)) {
      left.set(payment.fromId, left.get(payment.fromId)! + payment.amount);
      left.set(payment.toId, left.get(payment.toId)! - payment.amount);
    }
    expect([...left.values()].every((net) => net === 0n)).toBe(true);
  });

  it("suggests nothing when everyone is settled", () => {
    expect(suggestPayments([member("A", 0n), member("B", 0n)])).toEqual([]);
  });
});
