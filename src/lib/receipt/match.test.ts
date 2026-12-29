import { describe, expect, it } from "vitest";

import { matchAccount, shopCategory } from "./match";

describe("matchAccount", () => {
  const accounts = [
    { id: "cash", name: "Cash" },
    { id: "hdfc", name: "HDFC savings" },
    { id: "sbi", name: "State Bank" },
    { id: "axis", name: "Axis 5678" },
  ];
  const match = (
    card: { last4: string | null; bank: string | null },
    remembered: string | null = null,
  ) => matchAccount(card, accounts, remembered);

  it("takes the account these digits were saved to before", () => {
    expect(match({ last4: "1234", bank: "HDFC" }, "cash")).toBe("cash");
  });

  it("forgets one that has since been archived", () => {
    expect(match({ last4: "1234", bank: null }, "gone")).toBeNull();
  });

  it("knows an account named after its digits or its bank", () => {
    expect(match({ last4: "5678", bank: null })).toBe("axis");
    expect(match({ last4: "1234", bank: "HDFC" })).toBe("hdfc");
    expect(match({ last4: null, bank: "SBI" })).toBe("sbi");
  });

  it("does not choose between two at the same bank", () => {
    expect(
      matchAccount(
        { last4: "1234", bank: "HDFC" },
        [...accounts, { id: "card", name: "HDFC credit card" }],
        null,
      ),
    ).toBeNull();
  });

  it("does not take one whose name gives other digits", () => {
    expect(match({ last4: "1234", bank: "Axis" })).toBeNull();
  });

  it("takes the only account there is", () => {
    expect(
      matchAccount({ last4: "1234", bank: null }, [accounts[0]!], null),
    ).toBe("cash");
  });
});

describe("shopCategory", () => {
  const categories = [
    { id: "food", name: "Food", kind: "expense" as const },
    { id: "groceries", name: "groceries ", kind: "expense" as const },
    { id: "transport", name: "Transport", kind: "expense" as const },
    { id: "gifts-in", name: "Shopping", kind: "income" as const },
  ];

  it.each([
    ["Swiggy Limited", "food"],
    ["SWIGGY INSTAMART", "groceries"],
    ["Uber India Systems", "transport"],
    ["Sharma Restaurant", "food"],
  ])("knows %s", (name, id) => {
    expect(shopCategory(name, categories)).toBe(id);
  });

  it("does not guess for a person, or part of a word", () => {
    for (const name of ["Asha Test", "Olavi Test", "Cafeteria Rao", null]) {
      expect(shopCategory(name, categories)).toBeNull();
    }
  });

  it("offers only a spending category the person still has", () => {
    expect(shopCategory("Amazon", categories)).toBeNull();
    expect(shopCategory("Netflix", categories)).toBeNull();
  });
});
