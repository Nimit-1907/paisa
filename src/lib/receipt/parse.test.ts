import { describe, expect, it } from "vitest";

import {
  agreedAmount,
  dateUnsure,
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

  it("reads the other ways a date is printed", () => {
    expect(readWhen("Dec 28, 2026 at 7:42 PM")).toBe("2026-12-28T19:42");
    expect(readWhen("28/12/2026 07:42 pm")).toBe("2026-12-28T19:42");
    expect(readWhen("28-12-2026, 19:42")).toBe("2026-12-28T19:42");
    expect(readWhen("28 Dec 2026, 19:42:10")).toBe("2026-12-28T19:42");
    expect(readWhen("28 Dec 2026, 7:42:10 PM")).toBe("2026-12-28T19:42");
    // Not a time of day, and not half of one.
    expect(readWhen("28 Dec 2026, 13:42:10 pm")).toBeNull();
  });

  it("takes midday for a day printed without a time", () => {
    // The phone's own clock, on another line, is not the payment's.
    expect(readWhen("9:41 83\n28 Dec 2026")).toBe("2026-12-28T12:00");
  });

  it.each([
    ["28-Dec-2026 07:42 PM", "2026-12-28T19:42"],
    ["28th Dec 2026, 7:42 pm", "2026-12-28T19:42"],
    ["28 Dec 26, 7:42 pm", "2026-12-28T19:42"],
    ["28 Dec '26, 7:42 pm", "2026-12-28T19:42"],
    ["28/12/26 19:42", "2026-12-28T19:42"],
    ["28.12.2026 19:42", "2026-12-28T19:42"],
    ["2026-12-28 19:42:10", "2026-12-28T19:42"],
  ])("reads %s", (printed, local) => {
    expect(readWhen(printed)).toBe(local);
  });

  it("does not take a time or a small number for a year", () => {
    expect(readWhen("28 Dec 12:30 pm")).toBeNull();
    expect(readWhen("28 Dec 07.42 pm")).toBeNull();
    expect(readWhen("Pay 28 Dec 12 items")).toBeNull();
  });

  it("takes the time beside the day before one anywhere else", () => {
    expect(readWhen("9:41 AM 83\nPaid\n28 Dec 2026, 7:42 pm")).toBe(
      "2026-12-28T19:42",
    );
    expect(readWhen("9:41 AM 83\nPaid\n28 Dec 2026, 19:42")).toBe(
      "2026-12-28T19:42",
    );
    expect(readWhen("Paid at 7:42 pm\n28 Dec 2026")).toBe("2026-12-28T19:42");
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
      card: null,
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

  it("takes a time from the body before midday for the header's day", () => {
    const body = "28 Dec 2026, 7:42 pm";
    const header = "Transaction Successful\n28 Dec 2026";
    expect(parseReceipt({ ...paid, header, body }).at).toBe("2026-12-28T19:42");
    expect(parseReceipt({ ...paid, header, body: "" }).at).toBe(
      "2026-12-28T12:00",
    );
  });

  it("gives no name rather than an account number", () => {
    expect(parseReceipt({ ...paid, name: "XXXXXX1234" }).name).toBeNull();
    expect(parseReceipt({ ...paid, name: "" }).name).toBeNull();
  });
});

describe("the bank or card on a receipt", () => {
  const cardOf = (body: string, amounts: (string | null)[] = ["450"]) =>
    parseReceipt({ header: "", body, name: "", amounts, redHeader: false })
      .card;

  it("reads the account a payment left", () => {
    expect(
      cardOf("Paid to\nASHA\nDebited from\nXXXXXX1234 ₹450\nUTR: 600000000000"),
    ).toEqual({ last4: "1234", bank: null });
    expect(cardOf("Debited from\nHDFC Bank\n•••• 1234")).toEqual({
      last4: "1234",
      bank: "HDFC",
    });
  });

  it("does not take the other person's account for it", () => {
    expect(
      cardOf("Paid to\nASHA\nXXXXXX9999\nDebited from\nXXXXXX1234"),
    ).toEqual({ last4: "1234", bank: null });
    expect(cardOf("Paid to\nASHA\nXXXXXX9999")).toBeNull();
    expect(cardOf("Debited from\nCredited to\nXXXXXX9999")).toBeNull();
  });

  it("reads the account money came into", () => {
    expect(
      cardOf("Received from\nASHA\nXXXXXX9999\nCredited to\nXXXXXX1234"),
    ).toEqual({ last4: "1234", bank: null });
  });

  it("reads a bank and its digits printed without a label", () => {
    expect(cardOf("Completed\nState Bank of India 1234\nTo: ASHA")).toEqual({
      last4: "1234",
      bank: "SBI",
    });
  });

  it("does not take the amount beside a bank for its digits", () => {
    const bankOnly = { last4: null, bank: "HDFC" };
    for (const row of [
      "HDFC Bank ₹1500",
      "HDFC Bank Rs 1500",
      "HDFC Bank 1500.00",
    ]) {
      expect(cardOf(`Debited from\n${row}`)).toEqual(bankOnly);
      expect(cardOf(`Completed\n${row}`)).toBeNull();
    }
    // Its sign lost by the reader, or the amount not certain.
    expect(cardOf("Debited from\nHDFC Bank 1500", ["1,500"])).toEqual(bankOnly);
    expect(cardOf("Debited from\nHDFC Bank 1500", [null])).toEqual(bankOnly);
    expect(cardOf("Debited from\nHDFC Bank 1234 ₹1500", ["1500"])).toEqual({
      last4: "1234",
      bank: "HDFC",
    });
  });

  it("leaves a bank printed under the other person alone", () => {
    for (const body of [
      "Paid to\nASHA\nHDFC Bank 9999",
      "Paid to\nASHA\nasha@example\nHDFC Bank 9999\n28 Dec 2026",
      "To: ASHA\nHDFC Bank 9999",
      "Received from\nASHA\nHDFC Bank 9999",
      "You received ₹450\nFrom ASHA\nHDFC Bank 9999",
    ]) {
      expect(cardOf(body)).toBeNull();
    }
  });

  it("takes one after the person's part has ended", () => {
    const own = { last4: "1234", bank: "HDFC" };
    expect(
      cardOf("To ASHA\n₹450\nCompleted\n28 Dec 2026, 7:42 pm\nHDFC Bank 1234"),
    ).toEqual(own);
    expect(cardOf("To: ASHA\nFrom: DEMO\nHDFC Bank 1234")).toEqual(own);
  });

  it("gives nothing when two accounts could be the one", () => {
    expect(cardOf("HDFC Bank 1234\nAxis Bank 5678")).toBeNull();
    // Part of a longer number.
    expect(cardOf("Debited from\nXXXXXX12345678")).toBeNull();
  });
});

describe("the name on a receipt", () => {
  const named = (name: string) =>
    parseReceipt({
      header: "",
      body: "",
      name,
      amounts: ["450"],
      redHeader: false,
    }).name;

  it.each([
    ["Paid to\nAsha Test", "Asha Test"],
    ["Paid to Asha Test", "Asha Test"],
    ["Asha Test\n28 Dec 2026, 7:42 pm", "Asha Test"],
    ["Asha Test\nCompleted", "Asha Test"],
    ["Asha Test\nUPI transaction ID", "Asha Test"],
    ["Asha Test\nDebited from", "Asha Test"],
    ["Asha Test\n₹450", "Asha Test"],
    ["Asha Test\nStores", "Asha Test Stores"],
    ["Completed Projects Ltd", "Completed Projects Ltd"],
    ["7 Eleven", "7 Eleven"],
    ["Transaction ID", null],
  ])("is the name and nothing under it: %s", (read, name) => {
    expect(named(read)).toBe(name);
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
    card: null,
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

  it("says which card it was, digits or only a bank", () => {
    for (const card of [
      { last4: "1234", bank: null },
      { last4: null, bank: "HDFC" },
    ]) {
      expect(receiptDraft({ ...receipt, card }, options).card).toEqual(card);
    }
    expect(receiptDraft(receipt, options).card).toBeUndefined();
  });

  it("uses now for a date in the future, or none", () => {
    for (const at of ["2026-12-30T09:00", null]) {
      expect(receiptDraft({ ...receipt, at }, options).occurredAtLocal).toBe(
        "2026-12-29T10:15",
      );
    }
  });

  it("knows when that now is a guess, and forgives clocks a little apart", () => {
    expect(dateUnsure(null, options)).toBe(true);
    expect(dateUnsure("2026-12-30T09:00", options)).toBe(true);
    expect(dateUnsure("2026-12-29T10:18", options)).toBe(false);
    expect(dateUnsure("2026-12-28T21:18", options)).toBe(false);
    // Today with no time printed, shared in the morning.
    expect(dateUnsure("2026-12-29T12:00", options)).toBe(false);
    expect(dateUnsure("2026-12-30T12:00", options)).toBe(true);
  });

  it("leaves the amount for the person when it was not read", () => {
    expect(receiptDraft({ ...receipt, amount: null }, options).amount).toBe(
      "0",
    );
  });
});
