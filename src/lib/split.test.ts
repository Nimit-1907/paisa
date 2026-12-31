import { describe, expect, it } from "vitest";

import {
  equalShares,
  owedBetween,
  splitOrder,
  groupsTotal,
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

  it("finds fewer payments than paying the largest first would", () => {
    const people = [
      member("A", 500n),
      member("B", 300n),
      member("C", 300n),
      member("D", -600n),
      member("E", -500n),
    ];
    expect(suggestPayments(people)).toHaveLength(3);
  });

  it("squares any group, in at most one payment fewer than its people", () => {
    // Not random: the same groups every run, or a failure could not be found.
    let seed = 7;
    const next = (below: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % below;
    };
    for (let round = 0; round < 300; round += 1) {
      const count = 2 + next(round % 10 === 0 ? 17 : 8);
      const nets = Array.from({ length: count - 1 }, () =>
        BigInt(next(2001) - 1000),
      );
      nets.push(-nets.reduce((sum, net) => sum + net, 0n));
      const people = nets.map((net, index) => member(`P${index}`, net));
      const payments = suggestPayments(people);
      const left = new Map(people.map((person) => [person.id, person.net]));
      for (const { fromId, toId, amount } of payments) {
        expect(amount > 0n).toBe(true);
        left.set(fromId, left.get(fromId)! + amount);
        left.set(toId, left.get(toId)! - amount);
      }
      expect([...left.values()].every((net) => net === 0n)).toBe(true);
      const owing = nets.filter((net) => net !== 0n).length;
      expect(payments.length).toBeLessThanOrEqual(Math.max(0, owing - 1));
    }
  });

  it("is quick for fifteen people", () => {
    const people = Array.from({ length: 15 }, (_, index) =>
      member(`P${index}`, index < 14 ? BigInt(index * 37 - 200) : 0n),
    );
    people[14]!.net = -people.reduce((sum, person) => sum + person.net, 0n);
    const start = performance.now();
    suggestPayments(people);
    expect(performance.now() - start).toBeLessThan(250);
  });

  it("suggests nothing when everyone is settled", () => {
    expect(suggestPayments([member("A", 0n), member("B", 0n)])).toEqual([]);
  });
});

describe("groupsTotal", () => {
  const inr = (myNet: string) => ({ currencyCode: "INR", myNet });

  it("adds up what is coming and what is owed apart", () => {
    expect(groupsTotal([inr("500"), inr("-200"), inr("0")], "INR")).toEqual({
      coming: 500n,
      owing: 200n,
      partial: false,
    });
  });

  it("leaves another currency out, and says so only while it is open", () => {
    const usd = (myNet: string) => ({ currencyCode: "USD", myNet });
    expect(groupsTotal([inr("500"), usd("-50")], "INR")).toEqual({
      coming: 500n,
      owing: 0n,
      partial: true,
    });
    expect(groupsTotal([inr("500"), usd("0")], "INR").partial).toBe(false);
  });
});
