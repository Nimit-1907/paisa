import { describe, expect, it } from "vitest";

import {
  inkPath,
  joinLines,
  newestLast,
  type Piece,
  readShape,
  type Shape,
  withShape,
} from "@/lib/screen-shape";

describe("withShape", () => {
  const shape = (width: number): Shape => ({
    width,
    pieces: [["ink", 1, 2, 3, 4, 5]],
  });

  it("keeps one account's shape apart from another's", () => {
    const shapes = withShape(
      { "/accounts/a": shape(1) },
      "/accounts/b",
      shape(2),
    );
    expect(shapes).toEqual({
      "/accounts/a": shape(1),
      "/accounts/b": shape(2),
    });
  });

  it("lets go of the screens seen longest ago", () => {
    let shapes: Record<string, Shape | null> = {};
    for (let i = 0; i < 40; i++) shapes = withShape(shapes, `/${i}x`, shape(i));
    shapes = withShape(shapes, "/0x", shape(100));
    shapes = withShape(shapes, "/new", shape(101));
    expect(Object.keys(shapes)).toHaveLength(40);
    expect(shapes["/0x"]).toEqual(shape(100));
    expect(shapes["/1x"]).toBeUndefined();
  });
});

describe("newestLast", () => {
  it("goes by the order another tab stored, not this one's", () => {
    const a: Shape = { width: 1, pieces: [["ink", 1, 2, 3, 4, 5]] };
    const b: Shape = { ...a, width: 2 };
    const shapes = newestLast(
      { "/x": a, "/only": a, "/y": a },
      { "/y": b, "/x": b },
    );
    expect(Object.entries(shapes)).toEqual([
      ["/only", a],
      ["/y", b],
      ["/x", b],
    ]);
  });
});

describe("readShape", () => {
  it("keeps how far its header moved it, if that is a number", () => {
    const shape: Shape = { width: 1, pieces: [["hero", 1, 2, 3, 4, 5]] };
    expect(readShape({ ...shape, shift: -6 })).toEqual({ ...shape, shift: -6 });
    expect(readShape({ ...shape, shift: "6" })).toEqual(shape);
  });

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
