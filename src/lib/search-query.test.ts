import { describe, expect, it } from "vitest";

import { isSearchReason, searchAmount } from "@/lib/search-query";

describe("searchAmount", () => {
  it("reads a plain number as an amount in minor units", () => {
    expect(searchAmount("649", 2)).toBe(64900n);
    expect(searchAmount(" 649.5 ", 2)).toBe(64950n);
    expect(searchAmount("1,200", 2)).toBe(120000n);
  });

  it("allows a currency symbol in front", () => {
    expect(searchAmount("₹649", 2)).toBe(64900n);
    expect(searchAmount("$ 12.99", 2)).toBe(1299n);
    expect(searchAmount("Rs 649", 2)).toBe(64900n);
    expect(searchAmount("rs.649", 2)).toBe(64900n);
    expect(searchAmount("INR 1,000", 2)).toBe(100000n);
  });

  it("keeps a leading decimal point", () => {
    expect(searchAmount(".50", 2)).toBe(50n);
    expect(searchAmount("₹.5", 2)).toBe(50n);
    expect(searchAmount(".", 2)).toBeNull();
  });

  it("follows the currency's decimal places", () => {
    expect(searchAmount("649", 0)).toBe(649n);
  });

  it("leaves words, mixed queries and zero alone", () => {
    expect(searchAmount("netflix", 2)).toBeNull();
    expect(searchAmount("649 netflix", 2)).toBeNull();
    expect(searchAmount("rsvp", 2)).toBeNull();
    expect(searchAmount("0", 2)).toBeNull();
    expect(searchAmount("", 2)).toBeNull();
  });
});

describe("isSearchReason", () => {
  it("knows the five reasons and nothing else", () => {
    expect(isSearchReason("amount")).toBe(true);
    expect(isSearchReason("account")).toBe(true);
    expect(isSearchReason("payee")).toBe(true);
    expect(isSearchReason("tag")).toBe(false);
    expect(isSearchReason(null)).toBe(false);
  });
});
