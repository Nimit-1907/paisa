import { describe, expect, it } from "vitest";

import { changeSince, describeInsight, shareText } from "@/lib/insight";

/** The first thing read on Insights, and a wrong one is worse than none. */
describe("describeInsight", () => {
  const base = {
    kind: "expense" as const,
    periodKind: "month" as const,
    running: true,
    total: 100_000n,
  };

  it("names what most of it was, and its share", () => {
    expect(
      describeInsight({ ...base, top: { name: "Rent", total: 45_900n } }),
    ).toBe("Rent is your biggest expense this month, 45% of what you spent.");
    expect(
      describeInsight({
        ...base,
        kind: "income",
        top: { name: "Salary", total: 90_000n },
      }),
    ).toBe("Most came from Salary this month, 90% of what you received.");
  });

  it("says so when there is nothing", () => {
    expect(describeInsight({ ...base, total: 0n, top: null })).toBe(
      "Nothing spent this month.",
    );
    expect(
      describeInsight({
        ...base,
        kind: "income",
        periodKind: "week",
        total: 0n,
        top: null,
      }),
    ).toBe("Nothing received this week.");
  });

  it("speaks of a period that is over in the past", () => {
    expect(
      describeInsight({
        ...base,
        running: false,
        periodKind: "year",
        top: { name: "Rent", total: 50_000n },
      }),
    ).toBe("Rent was your biggest expense that year, 50% of what you spent.");
    expect(
      describeInsight({
        ...base,
        running: false,
        periodKind: "custom",
        total: 0n,
        top: null,
      }),
    ).toBe("Nothing spent in these days.");
  });

  it("works on amounts too large to be a safe integer", () => {
    const huge = 9_007_199_254_740_993n;
    expect(
      describeInsight({
        ...base,
        total: huge * 2n,
        top: { name: "Rent", total: huge },
      }),
    ).toContain("50% of what you spent");
  });
});

describe("shareText", () => {
  it("never rounds something down to nothing", () => {
    expect(shareText(1n, 1000n)).toBe("Under 1%");
    expect(shareText(0n, 1000n)).toBe("0%");
    expect(shareText(5n, 0n)).toBe("0%");
    expect(shareText(1000n, 1000n)).toBe("100%");
  });
});

describe("changeSince", () => {
  it("gives whole percent either way", () => {
    expect(changeSince(11_800n, 10_000n)).toBe(18);
    expect(changeSince(8_000n, 10_000n)).toBe(-20);
  });

  it("calls anything under 5% no change", () => {
    expect(changeSince(10_400n, 10_000n)).toBe(0);
    expect(changeSince(9_600n, 10_000n)).toBe(0);
    expect(changeSince(10_500n, 10_000n)).toBe(5);
  });

  it("has nothing to say with nothing before", () => {
    expect(changeSince(10_000n, 0n)).toBeNull();
  });
});
