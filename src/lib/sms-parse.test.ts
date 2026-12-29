import { describe, expect, it } from "vitest";

import { isBankSms, looksLikePayment, parseSms } from "@/lib/sms-parse";

const TODAY = new Date("2026-12-29T10:00:00+05:30");

describe("parseSms", () => {
  it("reads a UPI debit", () => {
    expect(
      parseSms(
        "Rs.450.00 debited from A/c XX4821 on 29-12-26 to VPA swiggy@icici (UPI Ref 436512998701). Not you? Call 18002586161",
        TODAY,
      ),
    ).toEqual({
      amount: "450.00",
      direction: "out",
      payee: "Swiggy",
      last4: "4821",
      day: "2026-12-29",
      ref: "436512998701",
    });
  });

  it("reads a card spend", () => {
    const parsed = parseSms(
      "INR 1,299.00 spent on Card XX9012 at AMAZON PAY on 28-Dec-26. Avl Lmt INR 48,701.00",
      TODAY,
    );
    expect(parsed.amount).toBe("1299.00");
    expect(parsed.direction).toBe("out");
    expect(parsed.payee).toBe("Amazon Pay");
    expect(parsed.last4).toBe("9012");
    expect(parsed.day).toBe("2026-12-28");
  });

  it("reads a salary credit, and not the balance", () => {
    const parsed = parseSms(
      "Your A/c XX4821 is credited with Rs.52,000.00 on 28-12-26 by NEFT from ACME PVT LTD. Avl Bal Rs.81,240.50",
      TODAY,
    );
    expect(parsed.amount).toBe("52000.00");
    expect(parsed.direction).toBe("in");
    expect(parsed.payee).toBe("Acme Pvt Ltd");
    expect(parsed.last4).toBe("4821");
  });

  it("takes the first money word: debited and then credited to a merchant is out", () => {
    expect(
      parseSms(
        "Rs 236 debited from a/c **4821 and credited to uber@axis. UPI Ref No 436511020345",
        TODAY,
      ).direction,
    ).toBe("out");
  });

  it("leaves what it cannot read empty", () => {
    const parsed = parseSms(
      "Txn of INR 799.00 on Card XX9012 is successful.",
      TODAY,
    );
    expect(parsed.amount).toBe("799.00");
    expect(parsed.payee).toBeNull();
    expect(parsed.last4).toBe("9012");
  });

  it("reads ₹ and amounts without paise", () => {
    expect(
      parseSms("₹2,500 sent to ravi.k@okhdfc from A/c XX1234", TODAY),
    ).toMatchObject({
      amount: "2500",
      payee: "Ravi K",
      direction: "out",
    });
  });

  it("refuses a day that does not exist", () => {
    expect(parseSms("Rs.10 debited on 31-02-26", TODAY).day).toBeNull();
  });
});

describe("looksLikePayment", () => {
  it("is a payment when money moves", () => {
    expect(looksLikePayment("Rs.450.00 debited from A/c XX4821")).toBe(true);
  });

  it("is not an OTP, even with an amount", () => {
    expect(
      looksLikePayment(
        "OTP 482910 for txn of Rs.450.00 at SWIGGY. Do not share.",
      ),
    ).toBe(false);
  });

  it("is not an advert without money moving", () => {
    expect(
      looksLikePayment("Get a loan of up to Rs.5,00,000 today! Apply now."),
    ).toBe(false);
  });
});

describe("isBankSms", () => {
  it("is a bank SMS when it names the account or card", () => {
    expect(
      isBankSms("Rs.450.00 debited from A/c XX4821 to VPA swiggy@icici"),
    ).toBe(true);
    expect(isBankSms("INR 1,299.00 spent on Card XX9012 at AMAZON PAY")).toBe(
      true,
    );
  });

  it("is not one for a payment app's receipt, which names no account", () => {
    expect(
      isBankSms("Paid ₹450 to Swiggy. UPI transaction ID 436512998701"),
    ).toBe(false);
  });
});
