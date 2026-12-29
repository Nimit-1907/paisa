import type { Worker } from "tesseract.js";

import { parseReceipt, type Receipt } from "./parse";
import { linesOf, PARAMETERS, readParts, type PartReader } from "./parts";
import type { Gray } from "./pixels";

/** Copied there by scripts/copy-ocr.mjs, under tesseract.js's version. */
const FILES = "/ocr/7.0.0";
/** Wide enough to read small print, small enough for a phone to hold. */
const MAX_WIDTH = 1440;
/** Longer than a slow first download; after it, the person types it in. */
const GIVE_UP_MS = 60_000;

/** The file is not a picture this browser can open. */
export class UnreadablePicture extends Error {
  override name = "UnreadablePicture";
}

/**
 * Reads a receipt on this device. The picture is not sent anywhere: the
 * reader itself is downloaded once, and the reading happens here.
 */
export async function readReceipt(
  picture: Blob,
  signal: AbortSignal,
): Promise<Receipt> {
  const image = await pixelsOf(picture);
  signal.throwIfAborted();

  let worker: Worker | null = null;
  let timer = 0;
  // A worker whose files fail to load may never answer, so waiting for it
  // always has an end.
  const stopped = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason as Error), {
      once: true,
    });
    timer = window.setTimeout(
      () => reject(new Error("Reading the receipt took too long.")),
      GIVE_UP_MS,
    );
  });

  const starting = startWorker();
  try {
    worker = await Promise.race([starting, stopped]);
    return parseReceipt(
      await Promise.race([readParts(readerFor(worker), image), stopped]),
    );
  } finally {
    window.clearTimeout(timer);
    // Still starting when it was stopped: ended as soon as it can be.
    if (worker) void worker.terminate();
    else
      void starting
        .then((late) => late.terminate())
        .catch((thrown) => console.error("[share] reader start", thrown));
  }
}

async function startWorker(): Promise<Worker> {
  const { createWorker, OEM } = await import("tesseract.js");
  return createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: `${FILES}/worker.min.js`,
    corePath: FILES,
    langPath: FILES,
    workerBlobURL: false,
  });
}

async function pixelsOf(picture: Blob): Promise<ImageData> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(picture);
  } catch {
    throw new UnreadablePicture();
  }
  const scale = Math.min(1, MAX_WIDTH / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) throw new Error("No canvas to read the receipt with.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

function toCanvas({ width, height, data }: Gray): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const image = new ImageData(width, height);
  for (let i = 0; i < data.length; i += 1) {
    image.data.fill(data[i] ?? 255, i * 4, i * 4 + 3);
    image.data[i * 4 + 3] = 255;
  }
  canvas.getContext("2d")?.putImageData(image, 0, 0);
  return canvas;
}

/** The steps in parts.ts, done by this worker. */
function readerFor(worker: Worker): PartReader {
  return {
    async lines(picture) {
      const { data } = await worker.recognize(
        toCanvas(picture),
        {},
        { text: true, blocks: true },
      );
      return linesOf(data);
    },
    async text(picture, as) {
      await worker.setParameters(PARAMETERS[as]);
      return (await worker.recognize(toCanvas(picture))).data.text.trim();
    },
  };
}
