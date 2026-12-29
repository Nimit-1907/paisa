import { isAmountText } from "./parse";

/**
 * The picture work behind reading a receipt, with no browser in it.
 *
 * The text reader does not know the rupee sign: it reads ₹450 as 2450 or
 * 3450 about half the time. So the sign is found by its shape and cut off
 * before the digits are read. Anything out of place gives no amount: a blank
 * costs a few taps, a wrong figure a wrong record.
 */
export type Gray = { width: number; height: number; data: Uint8Array };
export type Box = { x0: number; y0: number; x1: number; y1: number };

const MARGIN = 20;
/** The digit height the reader is most sure of. */
const DIGIT_HEIGHT = 48;
/** How far from its background a pixel is before it counts as ink. */
const INK = 60;
/** In heights of the sign: the most between one digit and the next. */
const DIGIT_GAP = 0.5;
/** The least before a tick or a word that ends the amount. */
const TICK_GAP = 0.3;
/** Wider than a space, so what is past it is something else on the line. */
const WORD_GAP = 0.9;
/** Shorter than this, ₹ and 5 look alike. */
const SMALLEST_SIGN = 18;

function median(values: number[]): number {
  values.sort((a, b) => a - b);
  return values[values.length >> 1] ?? 0;
}

function at(gray: Gray, x: number, y: number): number {
  return gray.data[y * gray.width + x] ?? 0;
}

/** Stretches of true, as [start, end), at least `min` long. */
function runs(flags: boolean[], min: number): [number, number][] {
  const found: [number, number][] = [];
  let start = -1;
  for (let i = 0; i <= flags.length; i += 1) {
    if (flags[i]) {
      if (start < 0) start = i;
    } else if (start >= 0) {
      if (i - start >= min) found.push([start, i]);
      start = -1;
    }
  }
  return found;
}

/** Where a coloured header ends: green for paid, red for failed. */
export function headerEnd({
  width,
  height,
  data,
}: {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}): number {
  const x = width - Math.max(1, Math.round(width * 0.006));
  const coloured = (y: number) => {
    const i = (y * width + x) * 4;
    const rgb = [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0];
    return Math.max(...rgb) - Math.min(...rgb) > 60;
  };
  let end = 0;
  while (end < height * 0.3 && coloured(end)) end += 1;
  return end;
}

/** A part of the picture as dark text on white, each row by its own paper. */
export function crop(gray: Gray, box: Box): Gray {
  const out = blank(box.x1 - box.x0, box.y1 - box.y0);
  for (let y = box.y0; y < box.y1; y += 1) {
    const row: number[] = [];
    for (let x = box.x0; x < box.x1; x += 4) row.push(at(gray, x, y));
    const paper = median(row);
    for (let x = box.x0; x < box.x1; x += 1) {
      const ink = Math.min(255, Math.abs(at(gray, x, y) - paper) * 1.6);
      out.data[(y - box.y0 + MARGIN) * out.width + x - box.x0 + MARGIN] =
        255 - ink;
    }
  }
  return out;
}

function blank(width: number, height: number): Gray {
  const full = { width: width + MARGIN * 2, height: height + MARGIN * 2 };
  return {
    ...full,
    data: new Uint8Array(full.width * full.height).fill(255),
  };
}

/** A line far taller than the rest: the amount, on a GPay receipt. */
export function tallLine(gray: Gray): Box | null {
  const { width, height } = gray;
  const x0 = Math.floor(width * 0.1);
  const x1 = Math.floor(width * 0.9);
  const inked: boolean[] = [];
  for (let y = 0; y < height; y += 1) {
    const row: number[] = [];
    for (let x = x0; x < x1; x += 3) row.push(at(gray, x, y));
    const paper = median([...row]);
    inked.push(row.some((shade) => Math.abs(shade - paper) > INK + 10));
  }

  const lines = runs(inked, 8);
  const usual = median(lines.map(([from, to]) => to - from));
  const [tallest] = lines
    .filter(
      ([from, to]) =>
        from < height * 0.6 &&
        to - from > usual * 1.6 &&
        to - from < height * 0.15,
    )
    .sort((a, b) => b[1] - b[0] - (a[1] - a[0]));

  // The whole width: an amount cut short here would read as a smaller one.
  return tallest ? { x0: 0, y0: tallest[0], x1: width, y1: tallest[1] } : null;
}

/** Red across the top: what a receipt for a failed payment has. */
export function headerIsRed(image: {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}): boolean {
  if (headerEnd(image) === 0) return false;
  const i = (image.width * 2 - 1) * 4;
  const [red = 0, green = 0, blue = 0] = image.data.slice(i, i + 3);
  return red > green + 60 && red > blue + 60;
}

type Glyph = {
  from: number;
  to: number;
  top: number;
  bottom: number;
  /** The pixels it is made of, by their place in the box. */
  own: Set<number>;
};

/**
 * The marks in a box, left to right: ink that touches is one mark. Columns
 * would not do, as the arm of a 4 can reach back under the bars of ₹.
 */
function glyphsIn(isInk: (x: number, y: number) => boolean, box: Box): Glyph[] {
  const width = box.x1 - box.x0;
  const height = box.y1 - box.y0;
  const seen = new Uint8Array(width * height);
  const glyphs: Glyph[] = [];

  for (let start = 0; start < seen.length; start += 1) {
    const own = new Set<number>();
    const glyph = { from: box.x1, to: box.x0, top: box.y1, bottom: box.y0 };
    const next = [start];
    while (next.length) {
      const i = next.pop()!;
      if (seen[i]) continue;
      seen[i] = 1;
      const column = i % width;
      const x = box.x0 + column;
      const y = box.y0 + Math.floor(i / width);
      if (!isInk(x, y)) continue;

      own.add(i);
      glyph.from = Math.min(glyph.from, x);
      glyph.to = Math.max(glyph.to, x + 1);
      glyph.top = Math.min(glyph.top, y);
      glyph.bottom = Math.max(glyph.bottom, y + 1);
      for (const dx of [-1, 0, 1]) {
        if (column + dx < 0 || column + dx >= width) continue;
        for (const dy of [-width, 0, width]) {
          const to = i + dx + dy;
          if (to >= 0 && to < seen.length && !seen[to]) next.push(to);
        }
      }
    }
    if (own.size) glyphs.push({ ...glyph, own });
  }
  return glyphs.sort((a, b) => a.from - b.from);
}

/**
 * Is this glyph ₹? Two bars across its top half and only a thin leg at the
 * foot, which no digit has: measured over a dozen fonts, a 5 comes nearest,
 * with a fuller foot and a bar a little short. One that touches the next
 * digit is too wide to pass, and then there is no telling where to cut.
 */
function isSign({ from, to, top, bottom, own }: Glyph, box: Box): boolean {
  const height = bottom - top;
  const width = to - from;
  if (height < SMALLEST_SIGN) return false;
  if (width > height * 0.85 || width < height * 0.3) return false;

  const filled = (y: number) => {
    let ink = 0;
    const row = (y - box.y0) * (box.x1 - box.x0) - box.x0;
    for (let x = from; x < to; x += 1) if (own.has(row + x)) ink += 1;
    return ink / width;
  };
  const bars: boolean[] = [];
  for (let y = top; y < top + height * 0.55; y += 1) {
    bars.push(filled(y) >= 0.86);
  }
  if (runs(bars, 1).length < 2) return false;

  let foot = 0;
  const footTop = Math.floor(top + height * 0.7);
  for (let y = footTop; y < bottom; y += 1) foot += filled(y);
  return foot / (bottom - footTop) < 0.43;
}

/** The last figure on a line that starts with ₹, if all of it is clear. */
function signedFigure(
  glyphs: Glyph[],
  box: Box,
): { sign: Glyph; digits: Glyph[] } | null {
  const signs = glyphs.flatMap((glyph, i) => {
    if (!isSign(glyph, box)) return [];
    // The first thing in its group, or after a minus or a plus. Behind a
    // digit or a letter it is not the sign, whatever it looks like.
    const before = glyphs[i - 1];
    const height = glyph.bottom - glyph.top;
    const alone =
      !before ||
      glyph.from - before.to > height * WORD_GAP ||
      before.bottom - before.top < height * 0.75;
    return alone ? [i] : [];
  });
  const signAt = signs.at(-1);
  const sign = signAt === undefined ? undefined : glyphs[signAt];
  if (signAt === undefined || !sign) return null;

  const height = sign.bottom - sign.top;
  const digits: Glyph[] = [];
  let usual: number | null = null;
  for (const glyph of glyphs.slice(signAt + 1)) {
    const last = digits.at(-1);
    const gap = glyph.from - (last ?? sign).to;
    if (gap > height * WORD_GAP) break;

    const tall = glyph.bottom - glyph.top;
    // Digits are all one height. The sign can come from another font, so
    // the first digit has more room to differ from it.
    const isDigit =
      glyph.to - glyph.from <= height &&
      (usual === null
        ? Math.abs(tall - height) <= height * 0.3
        : Math.abs(tall - usual) <= Math.max(2, usual * 0.15));
    const isPoint =
      tall <= height * 0.5 && glyph.top > sign.top + height * 0.55;

    if (isDigit || isPoint) {
      // Too far to be the next digit, too near to be something else.
      if (last && gap > height * DIGIT_GAP) return null;
      if (isDigit) usual ??= tall;
      digits.push(glyph);
    } else if (last && gap > height * TICK_GAP) {
      break;
    } else {
      // A tick close up, or a letter: no telling where the amount ends.
      return null;
    }
  }
  return { sign, digits };
}

/**
 * The amount on a line that has one: its digits without the rupee sign, how
 * many glyphs they are, and the amount as printed for a second reading.
 */
export function digitsAfterSign(
  gray: Gray,
  box: Box,
): { image: Gray; whole: Gray; glyphs: number } | null {
  const shades: number[] = [];
  for (let y = box.y0; y < box.y1; y += 1) {
    for (let x = box.x0; x < box.x1; x += 2) shades.push(at(gray, x, y));
  }
  const paper = median(shades);
  const isInk = (x: number, y: number) =>
    Math.abs(at(gray, x, y) - paper) > INK;

  const found = signedFigure(glyphsIn(isInk, box), box);
  if (!found) return null;
  const { sign, digits } = found;
  const [first] = digits;
  const last = digits.at(-1);
  if (!first || !last) return null;

  const top = Math.min(sign.top, ...digits.map((glyph) => glyph.top));
  const bottom = Math.max(sign.bottom, ...digits.map((glyph) => glyph.bottom));
  const to = Math.min(box.x1, last.to + 1);
  const lineBox = { x0: sign.from, y0: top, x1: to, y1: bottom };
  return {
    image: enlarged(
      without(gray, sign, box, paper),
      { ...lineBox, x0: first.from - 1 },
      paper,
    ),
    whole: enlarged(gray, lineBox, paper),
    glyphs: digits.length,
  };
}

/** The picture with one mark painted over, soft edge and all. */
function without(gray: Gray, { own }: Glyph, box: Box, paper: number): Gray {
  const data = gray.data.slice();
  const width = box.x1 - box.x0;
  for (const i of own) {
    const x = box.x0 + (i % width);
    const y = box.y0 + Math.floor(i / width);
    for (const dy of [-1, 0, 1]) {
      for (const dx of [-1, 0, 1]) {
        const to = (y + dy) * gray.width + x + dx;
        // What is ink next to it is its own, or it would be the same mark.
        if (to >= 0 && to < data.length) data[to] = paper;
      }
    }
  }
  return { ...gray, data };
}

/** A line of figures at the height they read best, dark on white. */
function enlarged(gray: Gray, box: Box, paper: number): Gray {
  let darkest = INK;
  for (let y = box.y0; y < box.y1; y += 1) {
    for (let x = box.x0; x < box.x1; x += 1) {
      darkest = Math.max(darkest, Math.abs(at(gray, x, y) - paper));
    }
  }

  const scale = DIGIT_HEIGHT / (box.y1 - box.y0);
  const width = Math.round((box.x1 - box.x0) * scale);
  const image = blank(width, DIGIT_HEIGHT);
  for (let y = 0; y < DIGIT_HEIGHT; y += 1) {
    for (let x = 0; x < width; x += 1) {
      // The average of the source pixels under this one.
      let sum = 0;
      let count = 0;
      const yEnd = Math.min(box.y1, box.y0 + Math.ceil((y + 1) / scale));
      const xEnd = Math.min(box.x1, box.x0 + Math.ceil((x + 1) / scale));
      for (let sy = box.y0 + Math.floor(y / scale); sy < yEnd; sy += 1) {
        for (let sx = box.x0 + Math.floor(x / scale); sx < xEnd; sx += 1) {
          sum += Math.abs(at(gray, sx, sy) - paper);
          count += 1;
        }
      }
      const ink = count ? Math.min(255, (255 * sum) / count / darkest) : 0;
      image.data[(y + MARGIN) * image.width + x + MARGIN] = 255 - ink;
    }
  }
  return image;
}

/**
 * Whether another reading, made with the sign still there, shows the same
 * figure. The sign may have come out as one more digit in front: 2, 3, 4 and
 * 7 have been seen. Commas count, or "1,450" would back "450".
 */
export function backs(withSign: string, read: string): boolean {
  const other = withSign.replace(/[^\d.,]/g, "").replace(/[.,]+$/, "");
  return other === read || (/^[2347]/.test(other) && other.slice(1) === read);
}

/**
 * A reading of the digits, kept only when nothing was lost or added: as many
 * characters as glyphs, and backed by the amount read with its sign.
 */
export function checkedAmount(
  text: string,
  glyphs: number,
  withSign: string,
): string | null {
  const read = text.replace(/\s/g, "");
  if (read.length !== glyphs || !isAmountText(read)) return null;
  return backs(withSign, read) ? read : null;
}
