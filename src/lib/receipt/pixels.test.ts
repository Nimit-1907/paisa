import { describe, expect, it } from "vitest";

import {
  checkedAmount,
  crop,
  digitsAfterSign,
  headerEnd,
  tallLine,
  type Box,
  type Gray,
} from "./pixels";

function page(width: number, height: number, shade: number): Gray {
  return { width, height, data: new Uint8Array(width * height).fill(shade) };
}

function fill(gray: Gray, box: Box, shade: number) {
  for (let y = box.y0; y < box.y1; y += 1) {
    gray.data.fill(shade, y * gray.width + box.x0, y * gray.width + box.x1);
  }
}

/** A 200 by 40 line with a 10px block at each x, 30 tall: stand-in glyphs. */
function line(xs: number[], paper = 255, ink = 0): Gray {
  const gray = page(200, 40, paper);
  for (const x of xs) fill(gray, { x0: x, y0: 5, x1: x + 10, y1: 35 }, ink);
  return gray;
}

const WHOLE: Box = { x0: 0, y0: 0, x1: 200, y1: 40 };

describe("digitsAfterSign", () => {
  it("drops the first glyph, the sign, and counts the rest", () => {
    expect(digitsAfterSign(line([100, 114, 128, 142]), WHOLE)?.glyphs).toBe(3);
  });

  it("stops at a wide gap, so a name beside the amount is left out", () => {
    expect(
      digitsAfterSign(line([10, 24, 38, 100, 114, 128]), WHOLE)?.glyphs,
    ).toBe(2);
  });

  it("gives nothing when there is no digit after the sign", () => {
    expect(digitsAfterSign(line([100]), WHOLE)).toBeNull();
    expect(digitsAfterSign(line([]), WHOLE)).toBeNull();
  });

  it("comes out dark on white from a dark screen", () => {
    const image = digitsAfterSign(line([100, 114], 20, 240), WHOLE)?.image;
    expect(image?.data[0]).toBe(255);
    expect(Math.min(...(image?.data ?? [255]))).toBeLessThan(40);
  });
});

describe("checkedAmount", () => {
  it("keeps a reading as long as the glyphs it came from", () => {
    expect(checkedAmount("450\n", 3)).toBe("450");
    expect(checkedAmount("1,05,000", 8)).toBe("1,05,000");
    expect(checkedAmount("289.72", 6)).toBe("289.72");
  });

  it("refuses one that lost or gained a glyph, or is not an amount", () => {
    expect(checkedAmount("450", 4)).toBeNull();
    expect(checkedAmount("05,000", 6)).toBeNull();
    expect(checkedAmount("", 0)).toBeNull();
  });
});

describe("crop", () => {
  it("is dark on white with a margin, whichever way it started", () => {
    const image = crop(line([100], 20, 240), WHOLE);
    expect([image.width, image.height]).toEqual([240, 80]);
    expect(image.data[0]).toBe(255);
    expect(image.data[40 * 240 + 125]).toBeLessThan(40);
  });
});

describe("tallLine", () => {
  it("finds a line much taller than the others", () => {
    const gray = page(300, 600, 255);
    for (const y of [20, 200, 240, 280, 320]) {
      fill(gray, { x0: 60, y0: y, x1: 200, y1: y + 12 }, 0);
    }
    fill(gray, { x0: 100, y0: 80, x1: 180, y1: 120 }, 0);
    expect(tallLine(gray)).toEqual({ x0: 0, y0: 80, x1: 300, y1: 120 });
  });

  it("finds none when every line is alike", () => {
    const gray = page(300, 600, 255);
    for (const y of [20, 60, 100]) {
      fill(gray, { x0: 60, y0: y, x1: 200, y1: y + 12 }, 0);
    }
    expect(tallLine(gray)).toBeNull();
  });
});

describe("headerEnd", () => {
  function screen(top: [number, number, number]) {
    const width = 20;
    const height = 100;
    const data = new Uint8ClampedArray(width * height * 4).fill(255);
    for (let i = 0; i < width * 12; i += 1) data.set(top, i * 4);
    return { width, height, data };
  }

  it("ends where a coloured header does", () => {
    expect(headerEnd(screen([15, 125, 50]))).toBe(12);
    expect(headerEnd(screen([150, 0, 20]))).toBe(12);
  });

  it("is nothing for a grey top", () => {
    expect(headerEnd(screen([30, 30, 32]))).toBe(0);
  });
});
