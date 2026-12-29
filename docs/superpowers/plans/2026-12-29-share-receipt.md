# Share a Receipt Picture Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A PhonePe or GPay receipt shared to Paisa opens Add Record filled in, and the person saves it.

**Architecture:** A share-only service worker holds the picture in one Cache entry and opens `/share?receipt=1`. That page reads it in the browser with tesseract.js, cutting the rupee sign off before reading digits. Pure functions turn the readings into a `RecordDraft` for the existing sheet.

**Tech Stack:** Next.js 15, TypeScript strict, tesseract.js 7.0.0, @tesseract.js-data/eng 1.0.0, vitest, Playwright.

**Spec:** docs/superpowers/specs/2026-12-29-share-receipt-design.md

## Global Constraints

- The picture is never uploaded by our code, stored past reading, or logged. Real receipts are never committed; fixtures use invented names and ids.
- The worker answers only `POST /share/receive`. No page or asset caching.
- Nothing is saved until Save. Disagreeing amount readings give no amount.
- Reader files are served from our own origin and loaded only on `/share`.
- No em dash in user-facing text; text 14px or larger; targets 44px; colours from tokens; amounts through `<Amount>`; no `any`.
- Add Record fits 360 by 640 without scrolling.
- Node 22 for builds.

## Review Focus

- A receipt shared while signed out or locked: it waits and opens afterwards (Task 4).
- A second receipt shared before the first is read: the newest wins (Task 4).
- Something that is not a receipt, or a corrupt file: Add Record opens empty with a plain message (Task 5).
- A receipt from another year or with a future date: a past date is kept, a future one becomes now (Task 1).
- "Enter it myself" tapped while reading: a late result must not overwrite typing (Task 5).

### Task 1: Read the meaning of a receipt

**Files:** Create `src/lib/receipt/parse.ts`, `src/lib/receipt/parse.test.ts`; modify `src/lib/share.ts`, `src/lib/share.test.ts`

**Produces:**
```ts
export type ReceiptReading = { header: string; body: string; name: string; amounts: (string | null)[] };
export type Receipt = { status: "paid" | "failed" | "pending"; type: "expense" | "income"; amount: string | null; name: string | null; at: string | null };
export function parseReceipt(reading: ReceiptReading): Receipt; // amount "1200.5", at "yyyy-mm-ddThh:mm"
export function readWhen(text: string): string | null;
export function agreedAmount(amounts: (string | null)[]): string | null;
export function receiptDraft(receipt: Receipt, options: { decimals: number; timeZone: string; now: Date }): Omit<RecordDraft, "mode">;
```

- [ ] Write failing tests: `agreedAmount(["40","40"])` is "40"; `["20","0"]`, `[null]` and `[]` are null; `[null,"18,000","18,000"]` is "18000"; malformed grouping "05,000" is null.
- [ ] `readWhen`: "09:18 pm on 28 Dec 2026" is "2026-12-28T21:18"; "28 Dec 2026, 7:42 pm" is "2026-12-28T19:42"; "12:05 am on 01 Jan 2026" is "2026-01-01T00:05"; "31 Feb 2026, 1:00 pm" is null.
- [ ] `parseReceipt`: "Transaction Failed" is failed; "pending" or "processing" is pending; "Received from" or "Credited to" is income; name "(5) SHREE TEST\nSTORES\ntest@ybl" is "SHREE TEST STORES".
- [ ] `receiptDraft`: a future `at` becomes now; a null amount gives "0". `sharedDraft` uses `readWhen` for text.
- [ ] Run `npx vitest run src/lib/receipt src/lib/share.test.ts`: FAIL. Implement. Run: PASS. Commit.

### Task 2: Cut off the rupee sign

**Files:** Create `src/lib/receipt/pixels.ts`, `src/lib/receipt/pixels.test.ts`

**Produces:**
```ts
export type Gray = { width: number; height: number; data: Uint8Array };
export type Box = { x0: number; y0: number; x1: number; y1: number };
export function headerEnd(image: { width: number; height: number; data: Uint8ClampedArray }): number; // 0 when no coloured header
export function crop(gray: Gray, box: Box): Gray;            // dark on white, 20px margin
export function tallLine(gray: Gray): Box | null;            // GPay's large amount
export function digitsAfterSign(gray: Gray, box: Box): { image: Gray; glyphs: number } | null;
export function checkedAmount(text: string, glyphs: number): string | null;
```
The algorithm is the one measured in the design: column runs from the right, stop at a gap over 0.45 of the height, drop the first run, scale to 48px tall. A reading counts only if well formed and as long as the glyph count.

- [ ] Write failing tests on small drawn grids: the first of four blocks is dropped and `glyphs` is 3; one block gives null; light on dark comes out dark on white; `checkedAmount("450", 3)` is "450", `("450", 4)` and `("05,000", 6)` are null; a grey top has `headerEnd` 0.
- [ ] Run: FAIL. Implement. Run: PASS. Commit.

### Task 3: The reader in the browser

**Files:** Create `src/lib/receipt/read.ts`, `scripts/copy-ocr.mjs`; modify `package.json` (dependencies; `predev` and `prebuild` run the script), `.gitignore` (`public/ocr/`), `next.config.ts` (`'wasm-unsafe-eval'`, long cache for `/ocr/`), `src/middleware.ts` (skip `ocr/`)

**Consumes:** Tasks 1 and 2. **Produces:** `readReceipt(picture: Blob, signal: AbortSignal): Promise<Receipt>`

- [ ] Script copies the tesseract worker, the LSTM cores and `4.0.0_best_int/eng.traineddata.gz` to `public/ocr/`.
- [ ] `readReceipt` imports tesseract.js dynamically with `workerPath`, `corePath`, `langPath` under `/ocr` and `workerBlobURL: false`, scales pictures wider than 1440px down, and ends its workers on finish, error or abort.
- [ ] Verified through Task 5's end-to-end test. `npm run typecheck && npm run build` passes. Commit.

### Task 4: Receive the share

**Files:** Modify `public/sw.js`, `src/app/manifest.ts`, `src/app/layout.tsx`, `src/middleware.ts` (skip `share/receive`); replace `src/components/pwa/remove-service-worker.tsx` with `share-worker.tsx`; create `src/app/share/receive/route.ts`, `src/lib/receipt/held.ts`; test `e2e/share.spec.ts`

**Produces:** `takeHeldReceipt(): Promise<Blob | null>` (cache `paisa-share`, key `/share/held`, header `x-held-at`; deletes on read; null after 10 minutes)

- [ ] Manifest: action `/share/receive`, POST, `multipart/form-data`, `files: [{ name: "receipt", accept: ["image/*"] }]`.
- [ ] Route `POST`: text redirects 303 to `/share?text=...`; a picture is ignored and redirects 303 to `/share?again=1`.
- [ ] e2e: manifest fields; a multipart POST from the page is answered by the worker and leaves one held entry; a second replaces it; the worker leaves `/records` uncached; signed out, the receipt opens after signing in; the POST route without the worker redirects as above.
- [ ] Run: FAIL. Implement. Run: PASS. Commit.

### Task 5: The screens

**Files:** Create `src/components/records/receipt-reading.tsx`; modify `share-landing.tsx`, `src/app/(app)/share/page.tsx`, `record-sheet.tsx` and `record-sheet-provider.tsx` (`RecordDraft.receipt?: Blob`), `CLAUDE.md`; test `e2e/share-receipt.spec.ts`

**Copy:** "Reading your receipt", "Pick a category now if you know it.", "Enter it myself", "This payment did not go through, so there is nothing to add.", "This payment is still pending. Share it again once it goes through.", "Could not read the amount. Type it in.", "Could not read that picture. Fill it in yourself.", "Paisa was not ready for that picture. Share it once more."

- [ ] e2e with receipts drawn in the test: a paid one fills 450, the name, date and picked category, and saves nothing; a failed one opens no sheet; a received one opens as income without the expense category; a non-picture opens an empty sheet with its message; "Enter it myself" is not overwritten; at 360 by 640 the sheet does not scroll and the picture opens larger; no request carries the picture.
- [ ] Run: FAIL. Implement. Run: PASS.
- [ ] Update the worker rule in CLAUDE.md. Run typecheck, lint, all unit tests, and the share, home and accessibility e2e suites. Commit.

### Task 6: On the phone

- [ ] With the owner's yes to deploy: share from PhonePe and GPay, and time it. Test GPay before claiming it works.
