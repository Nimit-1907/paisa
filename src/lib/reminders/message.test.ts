import { describe, expect, it } from "vitest";

import { reminderMessage } from "./message";

const bill = (
  name: string,
  amount: string,
  kind: "rule" | "card" = "rule",
) => ({
  kind,
  id: `id-${name}`,
  name,
  amount,
});
const say = (...bills: ReturnType<typeof bill>[]) =>
  reminderMessage({
    due_on: "2027-01-05",
    currency_symbol: "₹",
    decimal_places: 2,
    bills,
  });

describe("reminderMessage", () => {
  it("names one bill and opens it", () => {
    expect(say(bill("Rent", "1200000"))).toEqual({
      title: "Rent ₹12,000 is due tomorrow",
      body: "Paisa will record it tomorrow",
      tag: "bills-2027-01-05",
      path: "/recurring/id-Rent",
    });
  });

  it("never says a card is paid by itself", () => {
    const message = say(bill("HDFC Card bill", "185150", "card"));
    expect(message.title).toBe("HDFC Card bill ₹1,851.50 is due tomorrow");
    expect(message.body).toBe("Record the payment in Paisa once it is paid");
    expect(message.path).toBe("/accounts/id-HDFC Card bill");
  });

  it("adds several up in one, and opens Home", () => {
    const message = say(
      bill("Rent", "1200000"),
      bill("HDFC Card bill", "185100", "card"),
      bill("Netflix", "64900"),
      bill("Milk", "5000"),
      bill("Gym", "100000"),
    );
    expect(message.title).toBe("5 bills due tomorrow: ₹15,550");
    expect(message.body).toBe(
      "Rent ₹12,000, HDFC Card bill ₹1,851, Netflix ₹649 and 2 more",
    );
    expect(message.path).toBe("/home");
  });

  it("cuts a long note short", () => {
    const { title } = say(bill("a".repeat(500), "100"));
    expect(title).toBe(`${"a".repeat(39)}… ₹1 is due tomorrow`);
  });

  it("uses the person's own currency", () => {
    expect(
      reminderMessage({
        due_on: "2027-01-05",
        currency_symbol: "¥",
        decimal_places: 0,
        bills: [bill("Rent", "80000")],
      }).title,
    ).toBe("Rent ¥80,000 is due tomorrow");
  });
});
