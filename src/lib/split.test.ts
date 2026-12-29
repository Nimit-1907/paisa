import { describe, expect, it } from "vitest";

import { equalShares, suggestPayments } from "@/lib/split";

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
