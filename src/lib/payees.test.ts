import { describe, expect, it } from "vitest";

import { payeeTotals } from "./payees";

const paid = (payee: string | null, amount: string, category = "Food") => ({
  payee,
  amount,
  categoryName: category,
  categoryIcon: `${category}-icon`,
  categoryTint: "mint",
});

describe("payeeTotals", () => {
  it("adds up each payee, biggest first", () => {
    const totals = payeeTotals([
      paid("Metro", "9000", "Transport"),
      paid("Swiggy", "35000"),
      paid("Swiggy", "31000"),
    ]);
    expect(totals.map((row) => [row.name, row.total, row.count])).toEqual([
      ["Swiggy", "66000", 2],
      ["Metro", "9000", 1],
    ]);
  });

  it("treats casing and stray spaces as one name, newest spelling shown", () => {
    expect(
      payeeTotals([paid("Swiggy", "100"), paid(" swiggy ", "50")]),
    ).toEqual([
      expect.objectContaining({ name: "Swiggy", total: "150", count: 2 }),
    ]);
  });

  it("names the category used most often", () => {
    const [row] = payeeTotals([
      paid("DMart", "1", "Shopping"),
      paid("DMart", "1", "Groceries"),
      paid("DMart", "1", "Groceries"),
    ]);
    expect(row).toMatchObject({
      categoryName: "Groceries",
      categoryIcon: "Groceries-icon",
      categoryTint: "mint",
    });
  });

  it("skips records with no payee", () => {
    expect(payeeTotals([paid(null, "100"), paid("  ", "100")])).toEqual([]);
  });
});
