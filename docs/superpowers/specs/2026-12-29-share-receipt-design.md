# Share a payment receipt picture into Paisa

Status: approved by the owner on 2026-12-29. Category while reading and the
receipt picture were added the same day. The GPay reader test is still open.

## Why

After paying in PhonePe or GPay, the owner wants to share the receipt to
Paisa, find the details already filled in, and only have to save, as in
AboutMoney. Paisa's share target (2026-11-17-share-in-design.md) takes text
only, so it is missing from the share list when an app shares a picture.
That design ruled pictures out as heavy and unreliable. This reverses it.

Checked on the owner's Android 16 phone: AboutMoney accepts `image/*` and
bundles an on-device text reader (ML Kit). Paisa is installed there and
registered for shared text only.

## Goals

- Paisa is in Android's share list for a picture, as well as for text.
- A shared receipt opens Add Record with the type, amount, name (as the
  note), date and time. Account is the usual guess; the person picks the
  category, and can do so while the receipt is being read.
- A small picture of the receipt sits by the amount, to compare before
  saving. Nothing is saved until Save.
- The picture is read on the phone. It is not uploaded, kept or logged.
- Text shares keep working, and now use the date in the text if it has one.

## Non-goals

Several pictures at once, iPhone, an "Add from screenshot" button, AI
reading, keeping the receipt with the record, reading SMS or notifications,
spotting a receipt shared twice.

## Approaches

- **A. Read on the phone (chosen by the owner).** Private. Costs a small
  service worker and a first download of a few MB.
- B. Read on our server. No worker, but receipts are uploaded, large ones
  can be refused, and it adds server load.
- AI reading was left out: cost, a third party, and turned down before.

## How it works

1. The manifest's `share_target` becomes a multipart POST to
   `/share/receive`, taking title, text, url and one `image/*` file.
2. `public/sw.js` handles that one POST. Text goes on to `/share?text=...`.
   A picture is held in one Cache entry and `/share?receipt=1` opens. The
   worker answers no other request and stores no pages: Paisa stays online
   only.
3. `/share` takes the picture and deletes the held copy at once. Another
   share replaces an unread one; one older than 10 minutes is discarded.
   Sign-in and app lock still come first, and the picture waits behind them.
4. The reader (tesseract.js, English) loads only on this screen, from our
   own domain. The screen shows the picture, "Reading your receipt", the
   usual categories to pick from, and "Enter it myself".
5. A tested, pure parser turns the text into a draft, then Add Record opens
   with the category already picked, if one was. If the receipt turns out to
   be money received, an expense category is dropped.
6. Add Record shows the small picture; tapping it shows it larger. It lives
   in memory only and is gone when the sheet closes. Add Record must still
   fit 360 by 640 without scrolling.

If the worker is not there yet, the browser sends the share to the server.
A small `/share/receive` route then passes text on, ignores any picture
without storing it, and asks the person to share again. This is the one
case where a picture leaves the phone. The app installs the worker each
time it opens, so it should be rare.

## Wrong amounts

The reader may take the rupee sign for a digit, turning ₹450 into 2450. So
₹ is found by its shape and cut off, and the digits are read alone. The
amount is filled in only when all of this holds:

- a clear ₹ stands in front of it, touching nothing;
- there are as many characters as marks on the picture;
- the same line read with its ₹ shows the same figure, and so does the whole
  picture, when it shows a figure there;
- every place the amount is printed was read, and they agree.

Anything else leaves it empty for the person to type. A blank is better than
a believable wrong number.

A failed, cancelled or unpaid receipt is not filled in: the screen says the
payment did not go through. An unreadable date falls back to now, and a
future date is ignored. An unreadable picture still opens Add Record, empty.

## What the tests showed (2026-12-29)

- Plain reading often turns the rupee sign into a 2 or 3: 55 of 120 made-up
  receipts came out wrong. With the sign cut off: 119 right, 1 blank, 0 wrong.
- Six real PhonePe screenshots, dark theme: 6 of 6 amounts, dates and
  statuses. The coloured header must be cropped and read on its own. Names
  need stray characters from the profile icon removed and second lines joined.
- A review then drew harder receipts and got wrong amounts (₹ touching the
  4, no ₹ at all, a cashback row), so the rules above were made stricter.
  Over 210 made-up receipts: 132 right, 78 blank, 0 wrong. Of the 120 usual
  ones 100 were right; half of the 20 blanks are one font with an unusual ₹.
  The six real screenshots were read again with these rules: 6 of 6. Three
  were blank at first, because PhonePe's round Share button reads as "<5". A
  figure with no ₹ is now passed over once the amount is sure without it.
- Two real Paytm receipts were left blank, because a tick follows the amount.
  Both also print the amount in words, which was read correctly.
- Not tested yet: GPay, the picture PhonePe's Share Receipt makes, a light
  theme, and speed on a phone.

AboutMoney was watched handling a made-up receipt. It offers categories while
reading, shows the picture, then saves by itself with a short Undo. Paisa
takes the first two and not the third: the owner chose to keep Save.

## What changes

- `src/app/manifest.ts`, `public/sw.js`, new `/share/receive` route.
- `RemoveServiceWorker` becomes the piece that registers the new worker and
  still clears the old version's caches.
- `share-landing.tsx`, `src/lib/share.ts` and a new receipt parser.
- `next.config.ts`: the security policy gains `'wasm-unsafe-eval'`, which
  the reader needs to run. It does not allow ordinary `eval`.
- `CLAUDE.md`: the "No service worker" rule becomes "one worker, which only
  receives shares; no offline caching".
- One new dependency plus its language file. No database change.

## Order and proof

1. **Test the reader first**, on real PhonePe and GPay receipts. If it does
   not get the amount right, or leave it blank, on nearly all of them, stop
   and go back to the owner before building the rest.
2. Parser with unit tests, on receipts with personal details replaced.
   Real receipts are never committed.
3. Worker, route and screen, with end-to-end tests at 360px.
4. A real share from both apps on the owner's phone. That needs a deployed
   build and Paisa's installed app to pick up the new manifest; reinstalling
   it is the quick way. Deploying needs the owner's separate yes.
