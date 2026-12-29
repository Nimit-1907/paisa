import { describe, expect, it } from "vitest";

import {
  backs,
  checkedAmount,
  crop,
  digitsAfterSign,
  headerEnd,
  headerIsRed,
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

/** Something like ₹: two joined bars across the top and a leg. */
function sign(gray: Gray, x: number, ink = 0) {
  fill(gray, { x0: x, y0: 5, x1: x + 16, y1: 8 }, ink);
  fill(gray, { x0: x, y0: 13, x1: x + 16, y1: 16 }, ink);
  fill(gray, { x0: x + 11, y0: 8, x1: x + 14, y1: 13 }, ink);
  fill(gray, { x0: x + 6, y0: 16, x1: x + 10, y1: 35 }, ink);
}

/** A 200 by 40 line: a sign at each of `signs`, a digit at each of `xs`. */
function line(signs: number[], xs: number[], paper = 255, ink = 0): Gray {
  const gray = page(200, 40, paper);
  for (const x of signs) sign(gray, x, ink);
  for (const x of xs) fill(gray, { x0: x, y0: 5, x1: x + 10, y1: 35 }, ink);
  return gray;
}

const WHOLE: Box = { x0: 0, y0: 0, x1: 200, y1: 40 };

const glyphs = (gray: Gray) => digitsAfterSign(gray, WHOLE)?.glyphs ?? null;

describe("digitsAfterSign", () => {
  it("counts what follows the sign", () => {
    expect(glyphs(line([90], [110, 124, 138]))).toBe(3);
  });

  it("allows a space after the sign", () => {
    expect(glyphs(line([90], [126, 140, 154]))).toBe(3);
  });

  it("leaves out a name beside the amount, and a minus before it", () => {
    expect(glyphs(line([110], [10, 24, 38, 130, 144]))).toBe(2);
    const minus = line([110], [130, 144]);
    fill(minus, { x0: 95, y0: 19, x1: 104, y1: 22 }, 0);
    expect(glyphs(minus)).toBe(2);
  });

  it("gives nothing when no sign is there to cut off", () => {
    expect(glyphs(line([], [100, 114, 128]))).toBeNull();
    expect(glyphs(line([100], []))).toBeNull();
    expect(glyphs(line([], []))).toBeNull();
  });

  it("tells the sign from a digit tucked under it without touching", () => {
    // The arm of a 4 reaches back under the bars of ₹.
    const gray = line([90], [122, 136]);
    fill(gray, { x0: 108, y0: 5, x1: 114, y1: 35 }, 0);
    fill(gray, { x0: 103, y0: 24, x1: 114, y1: 28 }, 0);
    const found = digitsAfterSign(gray, WHOLE);
    expect(found?.glyphs).toBe(3);
    // And none of the sign is left in the picture of the digits: above the
    // arm, where its bars were, is only paper.
    const { width, data } = found!.image;
    const inked = (y: number) =>
      [...data.slice(y * width + 20, y * width + 26)].some(
        (shade) => shade < 200,
      );
    expect(inked(22)).toBe(false);
    expect(inked(53)).toBe(true);
  });

  it("knows a comma that hangs well below the line", () => {
    const gray = line([60], [80, 98, 112, 126]);
    fill(gray, { x0: 92, y0: 27, x1: 95, y1: 40 }, 0);
    expect(glyphs(gray)).toBe(5);
  });

  it("gives nothing when a digit comes before what looks like the sign", () => {
    // A 5 has a bar and a bowl, near enough to two bars in some fonts.
    expect(glyphs(line([110], [96, 130, 144]))).toBeNull();
  });

  it("gives nothing when more digits follow after a gap", () => {
    // A comma too faint to see: "₹1,450" must not become 1.
    expect(glyphs(line([60], [80, 108, 122, 136]))).toBeNull();
  });

  it("never ends the amount at a comma set apart from its digit", () => {
    const comma = line([60], [80, 116, 130, 144]);
    fill(comma, { x0: 104, y0: 31, x1: 107, y1: 38 }, 0);
    expect(glyphs(comma)).toBe(5);
    const far = line([60], [80, 126, 140]);
    fill(far, { x0: 108, y0: 31, x1: 111, y1: 38 }, 0);
    expect(glyphs(far)).toBeNull();
  });

  it("reads a sign drawn a little taller than the digits", () => {
    const gray = page(200, 40, 255);
    sign(gray, 60);
    for (const x of [80, 94, 108]) {
      fill(gray, { x0: x, y0: 11, x1: x + 10, y1: 35 }, 0);
    }
    expect(glyphs(gray)).toBe(3);
  });

  it("gives nothing when the print is too small to tell the sign", () => {
    const small = page(60, 14, 255);
    fill(small, { x0: 10, y0: 2, x1: 16, y1: 3 }, 0);
    fill(small, { x0: 10, y0: 5, x1: 16, y1: 6 }, 0);
    fill(small, { x0: 12, y0: 6, x1: 14, y1: 12 }, 0);
    fill(small, { x0: 18, y0: 2, x1: 22, y1: 12 }, 0);
    expect(digitsAfterSign(small, { x0: 0, y0: 0, x1: 60, y1: 14 })).toBeNull();
  });

  it("gives nothing when the sign runs into the first digit", () => {
    expect(glyphs(line([90], [106, 120, 134]))).toBeNull();
  });

  it("keeps a point, and stops before a tick after the amount", () => {
    const paise = line([60], [80, 94, 114, 128]);
    fill(paise, { x0: 107, y0: 31, x1: 110, y1: 35 }, 0);
    expect(glyphs(paise)).toBe(5);

    const ticked = line([60], [80, 94]);
    fill(ticked, { x0: 120, y0: 0, x1: 158, y1: 40 }, 0);
    expect(glyphs(ticked)).toBe(2);
  });

  it("gives nothing when something the wrong size is among the digits", () => {
    const close = line([60], [80, 94]);
    fill(close, { x0: 108, y0: 0, x1: 146, y1: 40 }, 0);
    expect(glyphs(close)).toBeNull();
  });

  it("comes out dark on white from a dark screen", () => {
    const image = digitsAfterSign(
      line([90], [110, 124], 20, 240),
      WHOLE,
    )?.image;
    expect(image?.data[0]).toBe(255);
    expect(Math.min(...(image?.data ?? [255]))).toBeLessThan(40);
  });
});

describe("backs", () => {
  it("takes the same figure, or one with the sign read as a digit", () => {
    expect(backs("₹1,450", "1,450")).toBe(true);
    expect(backs("21,450", "1,450")).toBe(true);
    expect(backs("%450.", "450")).toBe(true);
  });

  it("does not take a longer or a different one", () => {
    expect(backs("₹1,450", "450")).toBe(false);
    expect(backs("1450", "450")).toBe(false);
    expect(backs("₹1,450", "1")).toBe(false);
    expect(backs("", "1")).toBe(false);
  });
});

describe("checkedAmount", () => {
  it("keeps digits as many as their glyphs, that the other reading backs", () => {
    expect(checkedAmount("450\n", 3, "₹450")).toBe("450");
    expect(checkedAmount("1,05,000", 8, "%1,05,000")).toBe("1,05,000");
  });

  it("knows the sign read as a digit", () => {
    expect(checkedAmount("450", 3, "2450")).toBe("450");
    expect(checkedAmount("289.72", 6, "3289.72 ")).toBe("289.72");
  });

  it("refuses digits the other reading does not back", () => {
    expect(checkedAmount("4500", 4, "₹450")).toBeNull();
    expect(checkedAmount("450", 3, "₹1450.")).toBeNull();
    expect(checkedAmount("450", 3, "")).toBeNull();
  });

  it("refuses one that lost or gained a glyph, or is not an amount", () => {
    expect(checkedAmount("450", 4, "450")).toBeNull();
    expect(checkedAmount("05,000", 6, "05,000")).toBeNull();
    expect(checkedAmount("", 0, "")).toBeNull();
  });
});

describe("crop", () => {
  it("is dark on white with a margin, whichever way it started", () => {
    const image = crop(line([], [100], 20, 240), WHOLE);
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

  it("is red when the payment failed", () => {
    expect(headerIsRed(screen([150, 0, 20]))).toBe(true);
    expect(headerIsRed(screen([15, 125, 50]))).toBe(false);
    expect(headerIsRed(screen([30, 30, 32]))).toBe(false);
  });

  it("is nothing for a grey top", () => {
    expect(headerEnd(screen([30, 30, 32]))).toBe(0);
  });
});
