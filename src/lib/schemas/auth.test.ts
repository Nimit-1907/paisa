import { describe, expect, it } from "vitest";

import { verifyCodeSchema } from "./auth";

const check = (code: string) =>
  verifyCodeSchema.safeParse({
    email: "Asha@Example.com",
    code,
    purpose: "signup",
  });

describe("verifyCodeSchema", () => {
  it("takes six digits, leading zeros included", () => {
    const parsed = check(" 012345 ");
    expect(parsed.success && parsed.data.code).toBe("012345");
    expect(parsed.success && parsed.data.email).toBe("asha@example.com");
  });

  it("refuses anything else", () => {
    for (const code of ["", "12345", "1234567", "12a456", "123 456"]) {
      expect(check(code).success, code).toBe(false);
    }
  });
});
