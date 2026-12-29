import type { Page, PSM, WorkerParams } from "tesseract.js";

import { isAmountText, type ReceiptReading } from "./parse";
import {
  checkedAmount,
  crop,
  digitsAfterSign,
  headerEnd,
  tallLine,
  type Box,
  type Gray,
} from "./pixels";

/**
 * Which parts of a receipt are read, in what order, and how.
 *
 * With no browser and no reader of its own, so the same steps run against
 * a folder of pictures when they are being checked.
 */
export type ReadLine = { text: string; words: { text: string; box: Box }[] };

export type PartReader = {
  /** The whole picture, read first. */
  lines(picture: Gray): Promise<ReadLine[]>;
  /** One part of it: some lines of text, or the digits of one figure. */
  text(picture: Gray, as: "block" | "digits"): Promise<string>;
};

// The library's own enum is a value, and importing it here would load the
// library with every page that can read shared text.
const SINGLE_BLOCK = "6" as PSM;
const SINGLE_LINE = "7" as PSM;

export const PARAMETERS: Record<"block" | "digits", Partial<WorkerParams>> = {
  block: { tessedit_pageseg_mode: SINGLE_BLOCK, tessedit_char_whitelist: "" },
  digits: {
    tessedit_pageseg_mode: SINGLE_LINE,
    tessedit_char_whitelist: "0123456789,.",
  },
};

/** The status bar of a screenshot, whose battery figure is not an amount. */
const STATUS_BAR = 0.05;

export function linesOf(data: Page): ReadLine[] {
  return (data.blocks ?? [])
    .flatMap((block) => block.paragraphs.flatMap(({ lines }) => lines))
    .map(({ text, words }) => ({
      text: text.trim(),
      words: words.map((word) => ({ text: word.text, box: word.bbox })),
    }));
}

export async function readParts(
  reader: PartReader,
  image: { width: number; height: number; data: Uint8ClampedArray },
): Promise<ReceiptReading> {
  const { width, height } = image;
  const gray = toGray(image);
  const lines = await reader.lines(gray);

  // White on a colour is lost when the whole picture is read at once.
  const end = headerEnd(image);
  const header = end
    ? await reader.text(
        crop(gray, {
          x0: 0,
          y0: headerTop(end, width),
          x1: width,
          y1: end,
        }),
        "block",
      )
    : "";

  const beside = amountsAtTheRight(lines, width, height, end);
  const [first] = beside;
  const name = first
    ? await reader.text(
        crop(gray, {
          x0: nameStart(lines, first, width),
          y0: Math.max(0, first.y0 - 6),
          x1: nameEnd(lines, first, width),
          y1: Math.min(height, first.y0 + Math.floor(width * 0.2)),
        }),
        "block",
      )
    : (lines.find((line) => /^\W*(to|from)\b/i.test(line.text))?.text ?? "");

  const tall = tallLine(gray);
  const amounts: (string | null)[] = [];
  for (const box of tall ? [tall, ...beside] : beside) {
    const digits = digitsAfterSign(gray, box);
    amounts.push(
      digits &&
        checkedAmount(await reader.text(digits.image, "digits"), digits.glyphs),
    );
  }

  return {
    header,
    body: lines.map((line) => line.text).join("\n"),
    name,
    amounts,
  };
}

function toGray({
  width,
  height,
  data,
}: {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}): Gray {
  const gray = new Uint8Array(width * height);
  for (let i = 0; i < gray.length; i += 1) {
    const at = i * 4;
    gray[i] =
      ((data[at] ?? 0) * 3 + (data[at + 1] ?? 0) * 6 + (data[at + 2] ?? 0)) /
      10;
  }
  return { width, height, data: gray };
}

/** Where a line ends in a figure at the right edge, top to bottom. */
export function amountsAtTheRight(
  lines: ReadLine[],
  width: number,
  height: number,
  headerEnd: number,
): Box[] {
  const top = Math.max(headerEnd, height * STATUS_BAR);
  return lines
    .flatMap(({ words }) => {
      const last = words.at(-1);
      if (!last) return [];
      const { text, box } = last;
      // One that starts left of the middle is a large centred amount, which
      // tallLine finds whole.
      if (box.x0 < width / 2 || box.x1 < width * 0.75) return [];
      if (box.y0 < top) return [];
      const figure = /^\D{0,3}([\d,]+(?:\.\d{1,2})?)$/.exec(text)?.[1];
      if (!figure || !isAmountText(figure)) return [];
      return [
        {
          x0: Math.floor(width * 0.4),
          y0: Math.max(0, box.y0 - 4),
          x1: Math.min(width, box.x1 + 4),
          y1: Math.min(height, box.y1 + 4),
        },
      ];
    })
    .sort((a, b) => a.y0 - b.y0);
}

/**
 * How far across the name starts. Most receipts put a round picture before
 * it, which the reader turns into stray characters, so that is skipped
 * unless a real word is found there.
 */
export function nameStart(
  lines: ReadLine[],
  amount: Box,
  width: number,
): number {
  const pictureEnd = Math.floor(width * 0.18);
  const row = wordsBeside(lines, amount);
  const atTheEdge = row.some(
    ({ text, box }) => box.x0 < pictureEnd && /\p{L}{3}/u.test(text),
  );
  if (!atTheEdge) return pictureEnd;
  return Math.max(0, Math.min(...row.map(({ box }) => box.x0)) - 10);
}

/** Where the name has to end: a sign's width short of the amount's digits. */
export function nameEnd(lines: ReadLine[], amount: Box, width: number): number {
  const figure = Math.max(
    0,
    ...wordsBeside(lines, amount).map(({ box }) => box.x0),
  );
  const most = Math.floor(width * 0.77);
  return figure > width / 2
    ? Math.min(most, figure - (amount.y1 - amount.y0))
    : most;
}

function wordsBeside(lines: ReadLine[], { y0, y1 }: Box): ReadLine["words"] {
  return lines.flatMap(({ words }) =>
    words.filter(({ box }) => {
      const middle = (box.y0 + box.y1) / 2;
      return middle > y0 && middle < y1;
    }),
  );
}

/** Where a header's own text can start: under the status bar, if it has one. */
export function headerTop(headerEnd: number, width: number): number {
  return headerEnd > width * 0.2 ? Math.floor(width * 0.09) : 0;
}
