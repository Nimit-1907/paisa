import { describe, expect, it } from "vitest";

import { paintCategories, shownTints } from "./category-tints";

const row = (id: string, tint: string, more = {}) => ({
  id,
  tint,
  kind: "expense",
  archived: false,
  ...more,
});

describe("paintCategories", () => {
  it("gives Bills its own colour when Fuel has the same one", () => {
    const [fuel, bills] = paintCategories([
      row("fuel", "butter"),
      row("bills", "butter"),
    ]);
    expect(fuel!.tint).toBe("butter");
    expect(bills!.tint).not.toBe("butter");
  });

  it("agrees with what Add Record works out from the painted list", () => {
    const painted = paintCategories([
      row("fuel", "butter"),
      row("bills", "butter"),
      row("rent", "peri"),
    ]);
    const again = shownTints(painted);
    for (const each of painted) expect(again.get(each.id)).toBe(each.tint);
  });

  it("leaves income and archived ones out of the comparison", () => {
    const painted = paintCategories([
      row("old", "butter", { archived: true }),
      row("pay", "butter", { kind: "income" }),
      row("bills", "butter"),
    ]);
    expect(painted.map((each) => each.tint)).toEqual([
      "butter",
      "butter",
      "butter",
    ]);
  });
});
