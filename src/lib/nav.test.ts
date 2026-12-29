import { describe, expect, it } from "vitest";

import { isNavItemActive, NAV_ITEMS } from "@/lib/nav";

function on(pathname: string): string[] {
  return NAV_ITEMS.filter((item) => isNavItemActive(item, pathname)).map(
    (item) => item.label,
  );
}

describe("isNavItemActive", () => {
  it("lights one tab, the closest match", () => {
    expect(on("/review")).toEqual(["Activity"]);
    expect(on("/review/setup")).toEqual(["More"]);
    expect(on("/accounts/abc")).toEqual(["More"]);
    expect(on("/home")).toEqual(["Home"]);
    expect(on("/share")).toEqual([]);
  });
});
