import { describe, expect, it } from "vitest";

import { type Box, glidePath } from "./glide";

const at = (left: number, width = 80): Box => ({
  left,
  top: 0,
  width,
  height: 44,
});

describe("glidePath", () => {
  it("starts where it was and ends where it is going", () => {
    const path = glidePath(at(0), at(200, 100));
    expect(path[0]).toEqual(at(0));
    expect(path.at(-1)).toEqual(at(200, 100));
  });

  it("moves the edge in front first, either way", () => {
    const right = glidePath(at(0), at(100))[4]!;
    expect(right.left + right.width - 80).toBeGreaterThan(right.left);

    const left = glidePath(at(100), at(0))[4]!;
    expect(100 - left.left).toBeGreaterThan(180 - (left.left + left.width));
  });

  it("never stretches into a bar on a long way", () => {
    for (const box of glidePath(at(0), at(900))) {
      expect(box.width).toBeLessThanOrEqual(80 * 1.6 + 0.001);
      expect(box.width).toBeGreaterThan(0);
    }
  });

  it("goes down a list as it goes along a row", () => {
    const from = { left: 0, top: 0, width: 200, height: 44 };
    const path = glidePath(from, { ...from, top: 96 });
    expect(path[4]!.height).toBeGreaterThan(44);
    expect(path.at(-1)!.top).toBe(96);
  });
});
