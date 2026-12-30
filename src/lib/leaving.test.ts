import { describe, expect, it } from "vitest";

import { isLeaving, isReturning, willLeave, willReturn } from "./leaving";

describe("leaving", () => {
  it("is only what was said to leave", () => {
    willLeave(["a"], 0);
    expect(isLeaving(["a"], 1)).toBe(true);
    expect(isLeaving(["b"], 1)).toBe(false);
    expect(isLeaving([], 1)).toBe(false);
  });

  it("takes a whole day only when every record of it goes", () => {
    willLeave(["c", "d"], 0);
    expect(isLeaving(["c", "d"], 1)).toBe(true);
    expect(isLeaving(["c", "d", "e"], 1)).toBe(false);
  });

  it("turns round on Undo", () => {
    willLeave(["f"], 0);
    willReturn(["f"], 1);
    expect(isLeaving(["f"], 2)).toBe(false);
    expect(isReturning(["f"], 2)).toBe(true);
    willLeave(["f"], 3);
    expect(isReturning(["f"], 4)).toBe(false);
  });

  it("is forgotten after a while, and never for a long list", () => {
    willLeave(["g"], 0);
    expect(isLeaving(["g"], 10_001)).toBe(false);
    const many = Array.from({ length: 9 }, (_, index) => `m${index}`);
    willLeave(many, 0);
    expect(isLeaving(["m0"], 1)).toBe(false);
  });
});
