import { describe, expect, it } from "vitest";

import {
  inkPath,
  joinLines,
  type Piece,
  readShape,
  shapeRoute,
} from "@/lib/screen-shape";

describe("shapeRoute", () => {
  it("is the same for every account", () => {
    expect(shapeRoute("/accounts/3d6745f8-6a9e-4e94-80a2-993123e6bb84")).toBe(
      "/accounts/*",
    );
    expect(shapeRoute("/investments/goals")).toBe("/investments/goals");
  });
});

describe("readShape", () => {
  it("keeps only what is a piece", () => {
    const good: Piece = ["ink", 1, 2, 3, 4, 5];
    expect(
      readShape({
        width: 360,
        pieces: [good, ["ink", 1], ["x", 1, 2, 3, 4, 5]],
      }),
    ).toEqual({ width: 360, pieces: [good] });
  });

  it("is nothing for anything else", () => {
    for (const value of [null, "x", {}, { width: 1, pieces: [] }]) {
      expect(readShape(value)).toBeNull();
    }
  });
});

describe("joinLines", () => {
  it("makes one bar of a symbol and its figure", () => {
    expect(
      joinLines([
        ["ink", 0, 4, 10, 12, 6],
        ["ink", 11, 0, 80, 20, 6],
      ]),
    ).toEqual([["ink", 0, 0, 91, 20, 6]]);
  });

  it("leaves two lines, and two things on one line, alone", () => {
    const apart: Piece[] = [
      ["ink", 0, 0, 50, 12, 6],
      ["ink", 0, 20, 50, 12, 6],
      ["ink", 90, 20, 50, 12, 6],
    ];
    expect(joinLines(apart)).toEqual(apart);
  });
});

describe("inkPath", () => {
  it("draws the ink and nothing else, with corners that fit", () => {
    const path = inkPath([
      ["card", 0, 0, 100, 100, 16],
      ["ink", 10, 10, 40, 8, 20],
    ]);
    expect(path).toBe(
      "M14 10h32a4 4 0 0 1 4 4v0a4 4 0 0 1 -4 4h-32a4 4 0 0 1 -4 -4v0a4 4 0 0 1 4 -4z",
    );
  });
});
