import { describe, expect, it } from "vitest";

import {
  agreedAmount,
  parseReceipt,
  readWhen,
  receiptDraft,
  type Receipt,
} from "./parse";

describe("agreedAmount", () => {
  it("takes an amount every reading agrees on, without its commas", () => {
    expect(agreedAmount(["40", "40"])).toBe("40");
    expect(agreedAmount(["18,000", "18,000"])).toBe("18000");
    expect(agreedAmount(["289.72"])).toBe("289.72");
    expect(agreedAmount(["1,05,000"])).toBe("105000");
  });

  it("gives nothing when the readings disagree or there are none", () => {
    expect(agreedAmount(["20", "0"])).toBeNull();
    expect(agreedAmount([null])).toBeNull();
    // One place could not be read, so the other may be a different figure:
    // "Cashback won ₹10" under a payment of ₹450.
    expect(agreedAmount([null, "10"])).toBeNull();
    expect(agreedAmount([])).toBeNull();
  });

  it("gives nothing for a figure that lost its first digits", () => {
    expect(agreedAmount(["05,000"])).toBeNull();
    expect(agreedAmount([",500"])).toBeNull();
    expect(agreedAmount(["0"])).toBeNull();
  });
});

describe("readWhen", () => {
  it("reads the time and date either way round", () => {
    expect(readWhen("09:18 pm on 28 Dec 2026")).toBe("2026-12-28T21:18");
    expect(readWhen("28 Dec 2026, 7:42 pm")).toBe("2026-12-28T19:42");
    expect(readWhen("06:59 PM, 11 Sep 2023")).toBe("2023-09-11T18:59");
  });

  it("reads a time the reader ran into the next word", () => {
    expect(readWhen("07:42 pmon 28 Dec 2026")).toBe("2026-12-28T19:42");
  });

  it("knows midnight from noon", () => {
    expect(readWhen("12:05 am on 01 Jan 2026")).toBe("2026-01-01T00:05");
    expect(readWhen("12:05 pm on 01 Jan 2026")).toBe("2026-01-01T12:05");
  });

  it("refuses a day or a time that does not exist", () => {
    expect(readWhen("31 Feb 2026, 1:00 pm")).toBeNull();
    expect(readWhen("28 Dec 2026, 13:42 pm")).toBeNull();
    expect(readWhen("lunch tomorrow")).toBeNull();
  });
});

describe("parseReceipt", () => {
  const paid = {
    header: "Transaction Successful\n09:18 pm on 28 Dec 2026",
    body: "Paid to\nSHREE TEST\nDebited from",
    name: "(5) SHREE TEST\nSTORES\ntest@ybl",
    amounts: ["1,200.50", "1,200.50"],
    redHeader: false,
  };

  it("reads a payment", () => {
    expect(parseReceipt(paid)).toEqual({
      status: "paid",
      type: "expense",
      amount: "1200.50",
      name: "SHREE TEST STORES",
      at: "2026-12-28T21:18",
    });
  });

  it("knows a payment that failed or is still on its way", () => {
    expect(parseReceipt({ ...paid, header: "Transaction Failed" }).status).toBe(
      "failed",
    );
    expect(
      parseReceipt({ ...paid, header: "Transaction Pending" }).status,
    ).toBe("pending");
    expect(parseReceipt({ ...paid, header: "Processing" }).status).toBe(
      "pending",
    );
  });

  const statusOf = (header: string, body = "", redHeader = false) =>
    parseReceipt({ ...paid, header, body, redHeader }).status;

  it.each([
    "Payment of ₹450 failed",
    "Your payment has failed",
    "Payment was declined",
    "Payment to Asha failed",
    "Money transfer failed",
    "₹450 Failed",
    "x Failed",
    "Payment canceled",
    "Your transaction could not be completed",
    "Transaction Falled",
    "Transaction unsuccessful",
  ])("knows a failure: %s", (said) => {
    expect(statusOf(said)).toBe("failed");
    expect(statusOf("", said)).toBe("failed");
    expect(statusOf("9:41 Paytm", said)).toBe("failed");
  });

  it.each([
    "Payment for pending dues",
    "payment for cancelled order",
    "Transfer against failed delivery",
    "Payment to Pending Bills Desk",
  ])("does not take a note for the outcome: %s", (note) => {
    expect(statusOf("Transaction Successful", note)).toBe("paid");
  });

  it.each([
    "Payment failed for SHREE TEST",
    "Transaction failed (U30)",
    "Transaction failed x",
    "Payment to Asha failed U30",
  ])("knows a failure with more after it: %s", (said) => {
    expect(statusOf(said)).toBe("failed");
  });

  it("does not take a fee for a payment in progress", () => {
    expect(statusOf("", "Transfer processing fee ₹0")).toBe("paid");
  });

  it("knows a failure that gives its reason", () => {
    expect(statusOf("", "Payment to Asha failed due to a bank error")).toBe(
      "failed",
    );
    expect(statusOf("", "Your payment of ₹450 has been declined.")).toBe(
      "failed",
    );
  });

  it("takes a red header as a failure whatever was read in it", () => {
    expect(statusOf("Tramsacbon", "", true)).toBe("failed");
  });

  it("knows a payment in progress, and a fee that is not one", () => {
    expect(statusOf("Payment in progress")).toBe("pending");
    expect(statusOf("", "Payment is being processed")).toBe("pending");
    expect(statusOf("", "Completed\nProcessing fee ₹0")).toBe("paid");
  });

  it("does not take a shop's name for a failure", () => {
    expect(parseReceipt({ ...paid, name: "Failed Bakery\nx@ybl" }).status).toBe(
      "paid",
    );
  });

  it("knows money that came in", () => {
    for (const body of ["Received from\nTEST", "Credited to\nXXXX1234"]) {
      expect(parseReceipt({ ...paid, body }).type).toBe("income");
    }
  });

  it.each([
    "Money Received",
    "You received ₹450",
    "Payment received",
    "Received ₹450 from Asha",
  ])("knows money that came in: %s", (body) => {
    expect(parseReceipt({ ...paid, body }).type).toBe("income");
  });

  it("is an expense when it names both accounts", () => {
    const body = "Paid to\nTEST\nDebited from\nXX12\nCredited to\nXX34";
    expect(parseReceipt({ ...paid, body }).type).toBe("expense");
  });

  it("drops the To or From a name starts with", () => {
    expect(parseReceipt({ ...paid, name: "To Asha Test" }).name).toBe(
      "Asha Test",
    );
    expect(parseReceipt({ ...paid, name: "To: Asha Test" }).name).toBe(
      "Asha Test",
    );
    expect(parseReceipt({ ...paid, name: "Tony Stores" }).name).toBe(
      "Tony Stores",
    );
  });

  it("finds the date in the body when there is no header", () => {
    expect(
      parseReceipt({ ...paid, header: "", body: "28 Dec 2026, 7:42 pm" }).at,
    ).toBe("2026-12-28T19:42");
  });

  it("gives no name rather than an account number", () => {
    expect(parseReceipt({ ...paid, name: "XXXXXX1234" }).name).toBeNull();
    expect(parseReceipt({ ...paid, name: "" }).name).toBeNull();
  });
});

describe("receiptDraft", () => {
  const options = {
    decimals: 2,
    timeZone: "Asia/Kolkata",
    now: new Date("2026-12-29T04:45:00.000Z"),
  };
  const receipt: Receipt = {
    status: "paid",
    type: "expense",
    amount: "1200.50",
    name: "Asha Test",
    at: "2025-12-28T21:18",
  };

  it("fills a new record, keeping a date from another year", () => {
    expect(receiptDraft(receipt, options)).toMatchObject({
      type: "expense",
      amount: "120050",
      note: "Asha Test",
      accountId: "",
      categoryId: null,
      occurredAtLocal: "2025-12-28T21:18",
    });
  });

  it("uses now for a date in the future, or none", () => {
    for (const at of ["2026-12-30T09:00", null]) {
      expect(receiptDraft({ ...receipt, at }, options).occurredAtLocal).toBe(
        "2026-12-29T10:15",
      );
    }
  });

  it("leaves the amount for the person when it was not read", () => {
    expect(receiptDraft({ ...receipt, amount: null }, options).amount).toBe(
      "0",
    );
  });
});
