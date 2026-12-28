import { expect, it } from "vitest";

import { BRAND } from "./brand";
import { PALETTE } from "./tokens";

it("draws images in the light theme's own accent", () => {
  expect(BRAND.fill).toBe(PALETTE.light.accent.toLowerCase());
  expect(BRAND.on).toBe(PALETTE.light.onAccent.toLowerCase());
});
