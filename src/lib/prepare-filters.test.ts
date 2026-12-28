import { describe, expect, it } from "vitest";

import { prepareFilters } from "@/lib/prepare-filters";

describe("prepareFilters", () => {
  it("escapes what the user typed literally, and makes * a wildcard on both paths", () => {
    expect(prepareFilters({ search: "100%" }, 2).notePattern).toBe("100\\%");
    expect(prepareFilters({ search: "a_b" }, 2).notePattern).toBe("a\\_b");
    expect(prepareFilters({ search: "uber*ride" }, 2).notePattern).toBe(
      "uber%ride",
    );
  });

  it("keeps only real account ids", () => {
    expect(
      prepareFilters(
        {
          accountIds: [
            "a7000000-0000-4000-8000-0000000000a1",
            "x),or(user_id.neq.0",
          ],
        },
        2,
      ).accountIds,
    ).toEqual(["a7000000-0000-4000-8000-0000000000a1"]);
  });

  it("reads amounts in minor units and leaves what is unset as null", () => {
    const prepared = prepareFilters({ minAmount: "10", worth: "regret" }, 2);
    expect(prepared.min).toBe(1000n);
    expect(prepared.max).toBeNull();
    expect(prepared.worth).toBe(false);
    expect(prepared.notePattern).toBeNull();
  });
});
