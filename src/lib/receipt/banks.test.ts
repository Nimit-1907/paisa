import { describe, expect, it } from "vitest";

import { bankIn } from "./banks";

describe("bankIn", () => {
  it.each([
    ["State Bank of India 1234", "SBI"],
    ["Bank of India 1234", "Bank of India"],
    ["Union Bank of India 1234", "Union Bank"],
    ["Central Bank of India 1234", "Central Bank"],
    ["South Indian Bank 1234", "South Indian Bank"],
    ["Indian Bank 1234", "Indian Bank"],
    ["HDFC savings", "HDFC"],
    ["Cash", null],
  ])("knows %s", (text, bank) => {
    expect(bankIn(text)).toBe(bank);
  });
});
