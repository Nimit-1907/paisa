import { describe, expect, it } from "vitest";

import { buildReplay, replayAt } from "@/lib/replay";

const days = Array.from({ length: 6 }, (_, index) => `2026-12-0${index + 1}`);
const rows = [
  { on: "2026-12-02", categoryId: "food", total: "1000" },
  { on: "2026-12-03", categoryId: "fuel", total: "3000" },
  { on: "2026-12-04", categoryId: "food", total: "500" },
];

describe("buildReplay", () => {
  it("runs from the first record to today", () => {
    const replay = buildReplay(days, rows, "2026-12-05");
    expect(replay.steps).toEqual([
      { on: "2026-12-02", amount: 1000 },
      { on: "2026-12-03", amount: 3000 },
      { on: "2026-12-04", amount: 500 },
      { on: "2026-12-05", amount: 0 },
    ]);
    expect(replay.running.at(-1)).toEqual({ food: 1500n, fuel: 3000n });
  });

  it("reaches a record dated after today, which the list counts", () => {
    expect(buildReplay(days, rows, "2026-12-02").steps).toHaveLength(3);
  });

  it("has nothing to play without records", () => {
    expect(buildReplay(days, [], "2026-12-05").steps).toEqual([]);
  });
});

describe("replayAt", () => {
  const replay = buildReplay(days, rows, "2026-12-05");
  const at = (place: number) => replayAt(replay, ["fuel", "food"], place);

  it("starts at nothing, in the list's own order", () => {
    expect(at(0)).toEqual([
      { id: "fuel", amount: 0n },
      { id: "food", amount: 0n },
    ]);
  });

  it("puts whoever is ahead first", () => {
    expect(at(1)[0]).toEqual({ id: "food", amount: 1000n });
    expect(at(1.2)[0]!.id).toBe("food");
    expect(at(1.5)).toEqual([
      { id: "fuel", amount: 1500n },
      { id: "food", amount: 1000n },
    ]);
  });

  it("ends on the exact totals, however far it is pushed", () => {
    for (const place of [4, 9]) {
      expect(at(place)).toEqual([
        { id: "fuel", amount: 3000n },
        { id: "food", amount: 1500n },
      ]);
    }
  });
});
