import { describe, expect, it } from "vitest";

import { initials } from "./initials";

describe("initials", () => {
  it("takes the first letter of the first two words", () => {
    expect(initials("asha rao")).toBe("AR");
    expect(initials("Goa trip 2026")).toBe("GT");
    expect(initials("Rahul")).toBe("R");
  });

  it("keeps a character that is two code units whole", () => {
    expect(initials("🏖 beach")).toBe("🏖B");
  });

  it("is empty for no name", () => {
    expect(initials("  ")).toBe("");
  });
});
