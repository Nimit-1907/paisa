import { describe, expect, it } from "vitest";

import { rollPlaces } from "./roll";

const strips = (from: string, to: string, up: boolean) =>
  rollPlaces(from, to, up).map(({ strip }) => strip?.join("") ?? null);

describe("rollPlaces", () => {
  it("always reads as the new figure", () => {
    for (const [from, to] of [
      ["999", "1,000"],
      ["1,000", "7"],
      ["₹1.2L", "₹98K"],
    ] as const) {
      const places = rollPlaces(from, to, true);
      expect(places.map(({ char }) => char).join("")).toBe(to);
    }
  });

  it("rolls only the places that changed, up or down", () => {
    expect(strips("9,186", "9,386", true)).toEqual([
      null,
      null,
      "123",
      null,
      null,
    ]);
    expect(strips("42", "39", false)).toEqual(["43", "2109"]);
  });

  it("rolls over from 9 to 0", () => {
    expect(strips("999", "1,000", true)).toEqual([
      null,
      null,
      "90",
      "90",
      "90",
    ]);
  });
});
