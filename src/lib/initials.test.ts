import { describe, expect, it } from "vitest";

import { apart, initials } from "./initials";

describe("initials", () => {
  it("takes the first letter of the first two words", () => {
    expect(initials("asha rao")).toBe("AR");
    expect(initials("Goa trip 2026")).toBe("GT");
    expect(initials("Rahul")).toBe("R");
  });

  it("keeps a character that is two code units whole", () => {
    expect(initials("🏖 beach")).toBe("🏖B");
  });

  it("passes over brackets, quotes and dashes", () => {
    expect(initials("Bangkok (sample)")).toBe("BS");
    expect(initials("Goa - Pune")).toBe("GP");
    expect(initials("(Flat) 402")).toBe("F4");
  });

  it("still shows something for a name that is only punctuation", () => {
    expect(initials("???")).toBe("?");
  });

  it("is empty for no name", () => {
    expect(initials("  ")).toBe("");
  });
});

describe("apart", () => {
  it("is one letter until two people share it", () => {
    expect(apart(["Asha", "Ben", "Anil", "Kabir", "Karan"])).toEqual([
      "As",
      "B",
      "An",
      "Kab",
      "Kar",
    ]);
  });

  it("stops at three letters, and at the end of a name", () => {
    expect(apart(["Ravinder", "Ravindra", "Jo", "Joe"])).toEqual([
      "Rav",
      "Rav",
      "Jo",
      "Joe",
    ]);
  });

  it("takes both words of a name with two", () => {
    expect(apart(["Asha Rao", "Asha"])).toEqual(["AR", "Ash"]);
  });

  it("does not trip on an empty name", () => {
    expect(apart(["", "Ben"])).toEqual(["", "B"]);
  });
});
