import { describe, expect, it } from "vitest";

import { compareWithUsual } from "./weekly-recap";

describe("compareWithUsual", () => {
  it("says how far from a usual week, in whole percent", () => {
    expect(compareWithUsual(842000n, 956800n)).toBe("12% less than usual");
    expect(compareWithUsual(1100000n, 1000000n)).toBe("10% more than usual");
  });

  it("calls a small difference about the same", () => {
    expect(compareWithUsual(1040000n, 1000000n)).toBe(
      "About the same as usual",
    );
    expect(compareWithUsual(960000n, 1000000n)).toBe("About the same as usual");
  });

  it("says nothing with no usual week to compare", () => {
    expect(compareWithUsual(500000n, 0n)).toBeNull();
  });

  it("caps a jump at more than double", () => {
    expect(compareWithUsual(5000000n, 1000000n)).toBe(
      "More than double the usual",
    );
  });
});
