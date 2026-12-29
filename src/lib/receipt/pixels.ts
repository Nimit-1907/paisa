import { isAmountText } from "./parse";

/**
 * The picture work behind reading a receipt, with no browser in it.
 *
 * The text reader does not know the rupee sign: it reads ₹450 as 2450 or
 * 3450 about half the time. So the sign is cut off before the digits are
 * read, and a reading counts only if it is as long as the glyphs it had.
 */
export type Gray = { width: number; height: number; data: Uint8Array };
export type Box = { x0: number; y0: number; x1: number; y1: number };

const MARGIN = 20;
/** The digit height the reader is most sure of. */
const DIGIT_HEIGHT = 48;
/** How far from its background a pixel is before it counts as ink. */
const INK = 60;
/** A gap this much of the line's height ends the amount. */
const GAP = 0.45;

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

/**
 * The digits of the amount that ends a line, without its rupee sign, and
 * how many glyphs they are.
 */
export function digitsAfterSign(
  gray: Gray,
  box: Box,
): { image: Gray; glyphs: number } | null {
  const height = box.y1 - box.y0;
  const shades: number[] = [];
  for (let y = box.y0; y < box.y1; y += 1) {
    for (let x = box.x0; x < box.x1; x += 2) shades.push(at(gray, x, y));
  }
  const paper = median(shades);

  const columns: boolean[] = [];
  let darkest = INK;
  for (let x = box.x0; x < box.x1; x += 1) {
    let inked = false;
    for (let y = box.y0; y < box.y1; y += 1) {
      const ink = Math.abs(at(gray, x, y) - paper);
      if (ink > INK) inked = true;
      if (ink > darkest) darkest = ink;
    }
    columns.push(inked);
  }

  const glyphs = runs(columns, 2);
  let first = glyphs.length - 1;
  while (
    first > 0 &&
    (glyphs[first]?.[0] ?? 0) - (glyphs[first - 1]?.[1] ?? 0) < height * GAP
  ) {
    first -= 1;
  }
  const amount = glyphs.slice(Math.max(first, 0));
  const [sign, digit] = amount;
  const last = amount.at(-1);
  if (!sign || !digit || !last) return null;

  const from = box.x0 + Math.round((sign[1] + digit[0]) / 2);
  const to = Math.min(box.x1, box.x0 + last[1] + 1);
  const scale = DIGIT_HEIGHT / height;
  const image = blank(Math.round((to - from) * scale), DIGIT_HEIGHT);

  for (let y = 0; y < DIGIT_HEIGHT; y += 1) {
    for (let x = 0; x < image.width - MARGIN * 2; x += 1) {
      // The average of the source pixels under this one.
      let sum = 0;
      let count = 0;
      const yEnd = Math.min(box.y1, box.y0 + Math.ceil((y + 1) / scale));
      const xEnd = Math.min(to, from + Math.ceil((x + 1) / scale));
      for (let sy = box.y0 + Math.floor(y / scale); sy < yEnd; sy += 1) {
        for (let sx = from + Math.floor(x / scale); sx < xEnd; sx += 1) {
          sum += Math.abs(at(gray, sx, sy) - paper);
          count += 1;
        }
      }
      const ink = count ? Math.min(255, (255 * sum) / count / darkest) : 0;
      image.data[(y + MARGIN) * image.width + x + MARGIN] = 255 - ink;
    }
  }

  return { image, glyphs: amount.length - 1 };
}

/** A reading of the digits, kept only when nothing was lost or added. */
export function checkedAmount(text: string, glyphs: number): string | null {
  const read = text.replace(/\s/g, "");
  return read.length === glyphs && isAmountText(read) ? read : null;
}
