import { describe, expect, it } from "vitest";

import { singleParams } from "./search-params";

describe("singleParams", () => {
  it("keeps the first of a repeated key", () => {
    expect(singleParams({ m: ["2026-11", "2026-12"], q: "chai" })).toEqual({
      m: "2026-11",
      q: "chai",
    });
  });

  it("leaves a missing one undefined", () => {
    expect(singleParams({ m: undefined }).m).toBeUndefined();
  });
});
