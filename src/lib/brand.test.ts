import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

import { BAR, BRAND, PLAIN_PAGES } from "./brand";
import { PALETTE } from "./tokens";

it("draws images in the light theme's own accent", () => {
  expect(BRAND.fill).toBe(PALETTE.light.accent.toLowerCase());
  expect(BRAND.on).toBe(PALETTE.light.onAccent.toLowerCase());
});

it("matches the status bar to the page under it", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  const [light, dark] = [/:root\s*\{([^}]*)\}/, /\.dark\s*\{([^}]*)\}/].map(
    (block) => css.match(block)?.[1] ?? "",
  );
  for (const [bar, token] of [
    ["ground", "ground"],
    ["page", "background"],
    ["hero", "hero"],
  ] as const) {
    expect(light).toContain(`--${token}: ${BAR[bar].light};`);
    expect(dark).toContain(`--${token}: ${BAR[bar].dark};`);
  }
  expect(PLAIN_PAGES.test("/login")).toBe(true);
  expect(PLAIN_PAGES.test("/home")).toBe(false);
});
