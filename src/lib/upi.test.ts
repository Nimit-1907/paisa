import { describe, expect, it } from "vitest";

import { UPI_ID, upiLink } from "@/lib/upi";

describe("UPI_ID", () => {
  it("takes what banks give out", () => {
    for (const id of ["ben@ybl", "ben.k-1@okaxis", "9876543210@paytm"]) {
      expect(id).toMatch(UPI_ID);
    }
  });

  it("refuses what is not one, and anything that could add to a link", () => {
    for (const id of ["ben", "ben@", "b@ybl", "ben@ybl&am=1", "a b@ybl", ""]) {
      expect(id).not.toMatch(UPI_ID);
    }
  });
});

describe("upiLink", () => {
  it("says who, how much and for what", () => {
    expect(
      upiLink({
        id: "ben@ybl",
        name: "Ben & Co",
        amount: 123450n,
        note: "Goa trip",
      }),
    ).toBe(
      "upi://pay?pa=ben@ybl&pn=Ben%20%26%20Co&am=1234.50&cu=INR&tn=Goa%20trip",
    );
  });

  it("leaves the amount to the app when there is none", () => {
    expect(
      upiLink({ id: "ben@ybl", name: "Ben", amount: 0n, note: "Goa" }),
    ).not.toContain("am=");
  });

  it("cuts a long note without breaking an emoji", () => {
    const note = `${"a".repeat(49)}🏖️ and more`;
    expect(upiLink({ id: "ben@ybl", name: "Ben", amount: 0n, note })).toMatch(
      /a%F0%9F%8F%96$/,
    );
  });
});
