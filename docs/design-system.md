# Paisa: the design system

*Phase 15: white ground, one violet, few boxes.*

This is what the language **is** and why. The rules a change has to follow are
in `CLAUDE.md`; the design it was built from, with what was tried and turned
down, is `docs/superpowers/specs/2026-12-29-violet-redesign-design.md`.

The tokens live in `src/app/globals.css` and are mirrored in
`src/lib/tokens.ts` so they can be tested. `src/lib/tokens.test.ts` checks
that the two agree and that every pair of text and surface passes WCAG AA in
both themes. A colour in neither file does not exist.

## 1. The three ideas

**A figure, said as a sentence.** A screen leads with its number and the words
that say what it is: "₹5,496 left to spend". No label above it to match up,
no box around it. The size is the emphasis.

**One accent, and it means something.** Violet is *selected* or *do this*. It
fills one block of colour on a signature screen: the balance on Home, the
amount on Add Record. Green, red
and amber are kept for how the money is doing and never appear alone: there is
always an icon or a word beside them. Spending is plain text, because
spending is the ordinary case and red is for going over.

**Few boxes.** Lists are rows on the page with a hairline between them. A
panel is a soft fill with no border, for things that belong together. A
shadow means the thing floats, and only the bar and Add do.

## 2. Tokens

| Token | Light | Dark | What it is |
| --- | --- | --- | --- |
| `background` | `#ffffff` | `#0e0c15` | the page, sheets, dialogs |
| `surface` | `#f6f5fa` | `#17141f` | panels, inputs, pills that are off |
| `surface-muted` | `#eceaf4` | `#221e2d` | icon tiles, secondary buttons |
| `hairline` | `#e6e3ee` | `#2d283a` | dividers |
| `bar-muted` | `#ddd9ea` | `#322c42` | tracks, bars not being read |
| `text` | `#16131f` | `#f2f0f7` | |
| `text-secondary` | `#5f5a72` | `#a9a3ba` | |
| `accent` | `#6548f0` | `#a796ff` | selected, primary, fills |
| `accent-soft` | `#eeebff` | `#2a2350` | the current tab, highlights |
| `hero` | `#6548f0` | `#2b2362` | Home's balance, Add Record's head |
| `hero-top` | `#6f52fa` | `#4a3aa6` | the light end of `bg-hero-glow` |
| `hero-bottom` | `#4a2fd0` | `#271f5c` | its dark end |
| `income` | `#08704b` | `#5ad19c` | money in |
| `expense` | `#c2322b` | `#ff9186` | over, owed, destructive |
| `warning` | `#8a5000` | `#f2ba57` | nearly used, as text |
| `bar-warning` | `#e0a030` | `#f2ba57` | nearly used, as a bar |

**Radii:** hero 20, card 16, toast 14, control 12, segment 22, dock 32, sheet
24, dialog 20.

**Type:** Manrope at 500, 600 and 800. 12 for tab labels and chart ticks, 14
for supporting text, 16 for body and rows, 20 for titles, 28 and 40 for
figures, 56 for the amount in Add Record.

**Icons:** Hugeicons, stroke rounded, 1.5. All of them come through
`src/components/icons.tsx`. The set has no backspace, so the keypad's is drawn
there in the same stroke.

## 3. The mark

A stem and a coin that read as a P: `src/components/shared/brand-mark.tsx`.
The app icons (`/brand/*.png`), the splash and the share card are drawn from
the same component, so there is one place to change it.

## 4. The month ribbon

Home's own piece. One bar a day of everyday spending; what a recurring rule
posted is taken out and marked with a dot, because rent is not a choice made
on the 1st. The dashed line is what a day may cost, and it is drawn only when
there is a limit on the whole month: against Food's budget alone, every other
purchase would look like overspending. The scale is an ordinary busy day, so
one very large one does not press the rest flat.

It is a slider: tap, drag, or the arrow keys.

## 5. Motion

150 to 300ms, and only to say what happened: a sheet arriving, a bar filling
once, a saved row washing with the accent. A press gives slightly. All of it
stops under `prefers-reduced-motion`.

## 6. The sixteen tints

Accounts, categories and goals store one, and exports carry it. Only Add
Record's category choices paint them: there the same seven sit in the same
places every time, and the colour is what the thumb learns. Down a list they
said nothing the icon did not, so `Tile` stays neutral.

`tile-tint` draws one: the tint, with the icon in the same hue. No two on the
screen share a colour (`distinctTints`).

## 7. Save on Add Record

`bg-cta-glow`, the head's violet at both ends of the screen and the same in
both themes. No other button has it.
