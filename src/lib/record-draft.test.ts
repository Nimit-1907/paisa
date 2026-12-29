import { describe, expect, it } from "vitest";

import type { TransactionRow } from "@/lib/queries/transactions";

import { draftOf, withoutInactive } from "./record-draft";

const record = {
  id: "r1",
  type: "expense",
  amount: "45000",
  note: "Dinner at Barbeque Nation",
  occurredAt: "2026-10-03T14:30:00.000Z",
  accountId: "card",
  toAccountId: null,
  categoryId: "food",
  recurringRuleId: "rule-1",
} as TransactionRow;

describe("withoutInactive", () => {
  const draft = draftOf(
    { ...record, type: "transfer", toAccountId: "wallet", categoryId: null },
    "Asia/Kolkata",
  );

  it("keeps accounts and a category that are still open", () => {
    expect(
      withoutInactive(
        { ...draft, categoryId: "food" },
        { accountIds: ["card", "wallet"], categoryIds: ["food"] },
      ),
    ).toMatchObject({
      accountId: "card",
      toAccountId: "wallet",
      categoryId: "food",
    });
  });

  it("drops an archived account, To account or category", () => {
    expect(
      withoutInactive(
        { ...draft, categoryId: "old-cat" },
        { accountIds: ["bank"], categoryIds: ["food"] },
      ),
    ).toMatchObject({ accountId: "", toAccountId: null, categoryId: null });
  });
});
