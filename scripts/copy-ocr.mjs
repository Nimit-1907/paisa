/*
 * Puts the receipt reader's files under public/, so a phone fetches them
 * from Paisa and not from somebody else's CDN. Generated, never committed.
 *
 * The version is in the path because the files are cached for a year:
 * src/lib/receipt/read.ts asks for the same one.
 */
import fs from "node:fs";
import path from "node:path";

const modules = path.join(import.meta.dirname, "..", "node_modules");
const { version } = JSON.parse(
  fs.readFileSync(path.join(modules, "tesseract.js/package.json"), "utf8"),
);
const root = path.join(import.meta.dirname, "..", "public", "ocr");
const target = path.join(root, version);

fs.rmSync(root, { recursive: true, force: true });
fs.mkdirSync(target, { recursive: true });

for (const file of [
  "tesseract.js/dist/worker.min.js",
  // One of these is fetched, whichever the phone's processor supports.
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js",
  "@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
]) {
  fs.copyFileSync(
    path.join(modules, file),
    path.join(target, path.basename(file)),
  );
}
