import { describe, expect, it } from "vitest";

import { suggestRule, type Candidate } from "./recurring-suggest";

function candidate(overrides: Partial<Candidate> = {}): Candidate {
  return {
    key: "expense:c:a:gym",
    type: "expense",
    categoryId: "c",
    accountId: "a",
    label: "Gym",
    dates: ["2026-10-24", "2026-11-24", "2026-12-24"],
    amounts: [120000n, 120000n, 120000n],
    ...overrides,
  };
}

const TODAY = "2026-12-28";

describe("suggestRule", () => {
  it("finds a monthly one, next due a month after the last", () => {
    expect(suggestRule(candidate(), TODAY)).toEqual({
      key: "expense:c:a:gym",
      type: "expense",
      categoryId: "c",
      accountId: "a",
      label: "Gym",
      frequency: "monthly",
      amount: "120000",
      seen: 3,
      lastOn: "2026-12-24",
      nextOn: "2027-01-24",
      anchorDay: 24,
    });
  });

  it("allows short and long months between them", () => {
    const rule = suggestRule(
      candidate({ dates: ["2026-01-31", "2026-02-28", "2026-03-31"] }),
      "2026-04-02",
    );
    expect(rule?.frequency).toBe("monthly");
  });

  it("keeps a month-end bill at month end after February", () => {
    expect(
      suggestRule(
        candidate({ dates: ["2025-12-31", "2026-01-31", "2026-02-28"] }),
        "2026-03-01",
      )?.nextOn,
    ).toBe("2026-03-31");
  });

  it("keeps the 30th after a 30-day month and February", () => {
    expect(
      suggestRule(
        candidate({ dates: ["2026-01-30", "2026-02-28", "2026-03-30"] }),
        "2026-04-01",
      )?.nextOn,
    ).toBe("2026-04-30");
    // The last on a 30-day month's end, the 30th, but aimed at the 31st.
    expect(
      suggestRule(
        candidate({ dates: ["2026-03-31", "2026-04-30", "2026-05-31"] }),
        "2026-06-01",
      )?.nextOn,
    ).toBe("2026-06-30");
    // And the rule is told to aim at the 31st, not the 30th it starts on.
    expect(
      suggestRule(
        candidate({ dates: ["2026-03-31", "2026-04-30", "2026-05-31"] }),
        "2026-06-01",
      )?.anchorDay,
    ).toBe(31);
  });

  it("finds a weekly one with four or more", () => {
    const rule = suggestRule(
      candidate({
        dates: ["2026-12-01", "2026-12-08", "2026-12-15", "2026-12-22"],
        amounts: [5000n, 5000n, 5200n, 5000n],
      }),
      TODAY,
    );
    expect(rule).toMatchObject({ frequency: "weekly", nextOn: "2026-12-29" });
  });

  it("wants four before calling it weekly", () => {
    expect(
      suggestRule(
        candidate({ dates: ["2026-12-08", "2026-12-15", "2026-12-22"] }),
        TODAY,
      ),
    ).toBeNull();
  });

  it("is not a rhythm when one gap is off", () => {
    expect(
      suggestRule(
        candidate({ dates: ["2026-09-24", "2026-11-24", "2026-12-24"] }),
        TODAY,
      ),
    ).toBeNull();
  });

  it("is not a bill when the amount wanders more than 10%", () => {
    expect(
      suggestRule(candidate({ amounts: [29800n, 31900n, 26600n] }), TODAY),
    ).toBeNull();
    expect(
      suggestRule(candidate({ amounts: [99900n, 104000n, 99900n] }), TODAY),
    ).not.toBeNull();
  });

  it("has stopped when the last one is long past", () => {
    expect(
      suggestRule(
        candidate({ dates: ["2026-07-24", "2026-08-24", "2026-09-24"] }),
        TODAY,
      ),
    ).toBeNull();
  });

  it("offers the latest amount", () => {
    expect(
      suggestRule(candidate({ amounts: [99900n, 99900n, 104900n] }), TODAY)
        ?.amount,
    ).toBe("104900");
  });

  it("never dates the next one before today", () => {
    // Last on the 24th of November, a month on is the 24th of December,
    // which has passed: the one after that.
    expect(
      suggestRule(
        candidate({ dates: ["2026-09-24", "2026-10-24", "2026-11-24"] }),
        TODAY,
      )?.nextOn,
    ).toBe("2027-01-24");
  });

  it("two on one day are not a rhythm", () => {
    expect(
      suggestRule(
        candidate({ dates: ["2026-11-24", "2026-11-24", "2026-12-24"] }),
        TODAY,
      ),
    ).toBeNull();
  });
});
