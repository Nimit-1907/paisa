# Paisa: the design system

_White cards on a soft page, one violet._

This is what the language **is** and why. The rules a change has to follow are
in `CLAUDE.md`; the design it was built from, with what was tried and turned
down, is `docs/superpowers/specs/2026-12-29-violet-redesign-design.md`.

The tokens live in `src/app/globals.css` and are mirrored in
`src/lib/tokens.ts` so they can be tested. `src/lib/tokens.test.ts` checks
that the two agree and that every pair of text and surface passes WCAG AA in
both themes. A colour in neither file does not exist.

## 1. The three ideas

**A figure, said as a sentence.** A screen leads with its number and the words
that say what it is: "₹5,496 left to spend". No label above it to match up.
The size is the emphasis.

**One accent, and it means something.** Violet is _selected_ or _do this_. It
fills one block of colour on a signature screen: what is left on Home, the
amount on Add Record. Green, red
and amber are kept for how the money is doing and never appear alone: there is
always an icon or a word beside them. Spending is plain text, because
spending is the ordinary case and red is for going over.

**A card for each group.** Every signed-in screen is white cards on a soft
page: one card for what belongs together, 8px between cards, and rows inside
one split by a hairline. Nothing else marks a group, so there is no box in a
box and no shadow; a shadow means the thing floats, and only the bar and Add
do.

`PageShell` makes the page, `Card` and `ListCard` a card. Both move the tokens
under them (`on-ground`, `panel` in globals.css), so a shared part is right in
either place: on the page `surface` is a white card, and inside a card
`background` is the card and `surface` a shade darker.

## 2. Tokens

| Token            | Light     | Dark      | What it is                           |
| ---------------- | --------- | --------- | ------------------------------------ |
| `background`     | `#ffffff` | `#0e0c15` | the page, sheets, dialogs            |
| `surface`        | `#f6f5fa` | `#17141f` | panels, inputs, pills that are off   |
| `surface-muted`  | `#eceaf4` | `#221e2d` | icon tiles, secondary buttons        |
| `ground`         | `#f4f3f8` | `#0e0c15` | the soft page under cards            |
| `panel`          | `#ffffff` | `#1a1724` | a card on it                         |
| `well`           | `#f6f5fa` | `#221e2d` | a box inside a card                  |
| `hairline`       | `#e6e3ee` | `#2d283a` | dividers                             |
| `bar-muted`      | `#ddd9ea` | `#322c42` | tracks, bars not being read          |
| `text`           | `#16131f` | `#f2f0f7` |                                      |
| `text-secondary` | `#5f5a72` | `#a9a3ba` |                                      |
| `accent`         | `#6548f0` | `#a796ff` | selected, primary, fills             |
| `accent-soft`    | `#eeebff` | `#2a2350` | the current tab, highlights          |
| `hero`           | `#6548f0` | `#3d3187` | Home's card, Add Record's head, flat |
| `income`         | `#08704b` | `#5ad19c` | money in                             |
| `expense`        | `#c2322b` | `#ff9186` | over, owed, destructive              |
| `warning`        | `#8a5000` | `#f2ba57` | nearly used, as text                 |
| `bar-warning`    | `#e0a030` | `#f2ba57` | nearly used, as a bar                |
| `day-bar`        | `#cfc6fa` | `#4b3f8a` | a day, or a month, not being read    |
| `toast`          | `#ffffff` | `#322c42` | toasts and the selection bar         |

A toast also has `toast-line`, `toast-action` and a soft and an ink colour for
done, not done and news. They are in `globals.css` and `lib/tokens.ts`.

**Radii:** hero 24, card 16, toast 14, control 12, segment 22, dock 32, sheet
24, dialog 20.

**Type:** Manrope at 500, 600 and 800. 12 for tab labels and chart ticks, 14
for supporting text, 16 for body and rows, 20 for titles, 28 and 40 for
figures, 56 for the amount in Add Record.

**Icons:** Hugeicons, stroke rounded, 1.5. All of them come through
`src/components/icons.tsx`. The set has no backspace, so the keypad's is drawn
there in the same stroke.

### Space

Padding, margins and gaps are multiples of 4px. It is 4 and not 8 because the
44px tap target is not a multiple of 8, and Add Record has to fit 360 by 640.

| Where                       | Use           |
| --------------------------- | ------------- |
| Icon beside its text        | 4             |
| Inside a component          | 4, 8, 12, 16  |
| Between cards in a group    | 8             |
| Between groups and sections | 8, 16, 24, 32 |
| Nudging one line of text    | 2             |

Sizes, hairlines and the bars of a chart are not space.
`src/lib/spacing.test.ts` fails on anything else and names the exceptions.

## 3. The mark

A stem and a coin that read as a P: `src/components/shared/brand-mark.tsx`.
The app icons (`/brand/*.png`), the splash and the share card are drawn from
the same component, so there is one place to change it.

## 4. The month ribbon

Home's own piece, inside its violet card. One bar a day of everyday spending;
what a recurring rule posted is taken out and marked with a dot, because rent
is not a choice made on the 1st. A day a bill is still to come on has the dot
too. The scale is an ordinary day, so a very large one is cut with a slanted
break instead of pressing the rest flat. The dashed line is what a day may
still cost, the same figure as the sentence above it. It is drawn only with a
limit on the whole month, and only when some day comes near it.

It is a slider: tap, drag, or the arrow keys. The line under it opens that day
in Activity.

## 5. Motion

150 to 300ms, and only to say what happened: a sheet arriving, a bar filling
once, a saved row washing with the accent. A press gives slightly. All of it
stops under `prefers-reduced-motion`.

Each of these lives in one shared part, so a new screen gets it by using it:

- **The chosen one slides over** (`Glide`): the bar, the sidebar, the
  Investments tabs and `SegmentedControl`. The edge in front leaves first.
- **A switch's knob stretches**, and lands round.
- **A menu grows from what opened it.**
- **Search opens out from its button** (`lib/search-from.ts`).
- **Loading shapes are the screen that is coming.** `Handoff`, in
  `ScreenSkeleton`, draws the screen as it was last time: `lib/screen-shape.ts`
  remembers where its cards, tiles and lines sat, on this device, never a word
  or a figure. Each account, group or goal has a shape of its own. The first
  time it draws the parts its `loading.tsx` lists, in the screen's own order. One light passes over them all, and then a light
  runs down the screen and wipes them off, so no row is ever half and half.
  The screen can be used at once.
- **A motion on a new screen starts once that screen is drawn**
  (`animateOnceDrawn`), or a phone would miss most of it.
- **A slow button fills as it works** (`ProgressButton`, `useWork`). No
  percentage unless it is measured.
- **Deleting something with a history is held, not tapped** (`hold` on
  `ConfirmDialog`). A key press or a screen reader does it at once.
- **A deleted row folds away, and Undo opens it again** (`FoldRow`). Whoever
  deletes calls `willLeave` (`lib/leaving.ts`) first; a row that goes for any
  other reason, a filter or another month, just goes. A day's card folds whole.
- **A figure's digits roll into place** when it changes (`RollingAmount`),
  only the ones that changed. The figure in the page is always the new one:
  the digits it passes are drawn by CSS.
- **Swipe buttons spread and stretch** with the row (`ListRow`, `swipeSlot`).
  Right is always Edit, left is always Delete. The button fills to the card's
  edge (`row-edges`), one row is open at a time, and a scroll or a touch
  elsewhere shuts it.
- **Done draws itself** (`DrawnCheck`): a circle closes, then the tick. In
  every success toast, on a bill just paid and where a goal is reached.
- **A new theme spreads from what was tapped** (`wipeTheme`).
- **A group's people are a stack that spreads on a tap** (`FaceStack`), until
  somebody owes. Then they are a bar each (`BalanceChart`), up for what they
  get back and down for what they owe, slid along like the day bars.
- **A dragged row lifts, and swings** with its speed, at most 2 degrees. The
  rows it passes slide aside, and it slides into its place when let go.
- **"Worth it?" pours full** when it is tapped, not when it is opened.

## 6. The sixteen tints

Accounts, categories and goals store one, and exports carry it. A category is
painted wherever it appears (`<Tile tinted>`): the same few come back every
day, and the colour is how they are found. An account, a goal, a transfer and
everything else stay neutral.

`tile-tint` draws one: the tint, with the icon in the same hue. No two of the
choices share a colour (`distinctTints`), and Home and Activity give a
category the colour it has on Add Record (`lib/category-tints.ts`).

## 7. Add and Save

`bg-cta`, flat violet and the same in both themes. The buttons that add and save a record have it: the round Add,
the sidebar's Add record, and Save. No other button does.

## 8. Activity

The month is the title, and from the top each thing is the control for what is
under it: the month chooses another month, a total narrows to its kind, a bar
goes to its day. `src/components/activity/`.

- **Totals** (`totals-bar`). Under the day bars, in the same card: Spent,
  Received, Transfers and the filter. The chosen one is soft violet with a ×. They are in full up to seven
  figures. The figures ignore the kind chosen,
  because each is still the way to the others.
- **Day bars** (`day-strip`). One bar a day, a slider: tap, slide or the arrow
  keys. The scale is five ordinary days, and a day past that is cut with a
  slanted break. They stay at the top while the list scrolls, with search
  beside them. A finger that is only scrolling past moves nothing.
- **The ledger** (`ledger`). A card a day. The date in a 44px margin, in view for as long as
  its day is.
- **Search and add** (`find`). One field in the header's place. Words search
  every month and give a total, six months of bars and the records. An amount
  first is a record to save: "250 chai".
- **Picking several.** Hold a record, or Filter, then Select. The bar takes the
  dock's place.

## 9. Insights

One period and one side of it, in the order the questions come.
`src/components/analysis/`.

- **The period** (`period-header`, `period-sheet`). The title, as the month is
  on Home and Activity. A tap opens Week, Month, Year and Range, each with
  what was spent. The next arrow is there only when there is a next.
- **The answer** (`period-totals`). Spent and Received are the switch. One
  sentence names what most of it was. Then the average day, and the change
  since the same days before: under 5% is "About the same".
- **Last week** (`weekly-recap`). Only beside a week or month with today in it.
- **Where it went** (`category-list`). Home's rows with the share. Five, then
  Show all.
- **Replay** (`category-replay`, `lib/replay`). Beside that heading. The rows
  grow from the first record, day by day or month by month, in 2.4 to 5
  seconds, and one that overtakes another covers it on the way up. The strip
  slides to any day; Done brings the list back. With less motion asked for it
  opens on the last day and only slides.
- **Day by day** (`spending-calendar`, `period-bars`). A month is a calendar,
  darker for more. A week, a year or a range is bars to slide along. The line
  above names the biggest until another is picked, and opens its records.
- **Balance** (`balance-line`). Up to today. The axis keeps as many decimals as
  its three labels need to differ.

## 10. Budgets

One card for the month, one for its categories. `src/components/budgets/`.

- **The month** (`month-summary`). What is left, the bar, what a day may cost
  once the bills are set aside, where the month ends, and the limit. Amber
  from 80% while it runs, never for a month that is over.
- **The day line** (`budget-list`, `lib/budget-days`). One dotted line down
  every bar, on today until it is slid. Ahead, the solid bar is what is spent
  and the pale one where it is going. The heading becomes the answer ("3 over
  by 31 Dec") and Add becomes Back to today, so neither is under the dock. No
  look ahead before the third day; a past month has no line.
- **The sheets** (`limit-sheet`). One form for a category and for the month,
  with Add Record's number keys. The button says what it will save. Undo puts
  back what was there; a run of months has none.

## 11. The shared parts

One of each. A new screen uses these and draws no second version.

| Part                           | Where                      | What is settled                                                                                                                                                                                                                |
| ------------------------------ | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A group                        | `shared/section`           | A 44px heading, an optional count, at most one action on the right (`heading-button`), and the card under it                                                                                                                   |
| What a screen leads with       | `shared/hero-stat`         | One card: a 32px figure, the words after it, and two facts under a hairline                                                                                                                                                    |
| A row                          | `shared/list-row`          | 64px, a 40px tile, a 16px name, a 14px quiet line, the amount on the right. Swipe, hold or right-click for its actions                                                                                                         |
| A place to go                  | `shared/link-row`          | An icon, its name, one line and a chevron: More, Explore                                                                                                                                                                       |
| What can be done to this       | `shared/action-row`        | Icons with a word under each, on one line, on a page about one thing                                                                                                                                                           |
| What is true of this           | `shared/facts`             | Name on the left, value on the right                                                                                                                                                                                           |
| A person or a group            | `shared/initials`          | Letters in a circle, so it is never read as a category                                                                                                                                                                         |
| Put away                       | `shared/fold`              | "Archived 3", closed until asked                                                                                                                                                                                               |
| What a screen adds             | `shared/heading-button`    | Violet words with a plus on its list's heading; the round Add button is the only filled plus                                                                                                                                   |
| What to do with this thing     | `shared/action-row`        | Edit, Delete and the rest in one row under the figure, on every detail page                                                                                                                                                    |
| A pill you choose from         | `lib/choice-pill`          | `chosen` when on, `surface` with ink words when off                                                                                                                                                                            |
| A record                       | `records/record-row`       | 44px tile, its name first (up to two lines), then category and account. Spending has no sign, money in is green with a plus, a transfer is grey                                                                                |
| A stretch of time as the title | `layout/title-header`      | Activity's month, Insights' period and Budgets: the name, a quiet line, arrows, search, profile                                                                                                                                |
| A total that is a button       | `shared/total-chip`        | 52px. On is soft violet with violet words                                                                                                                                                                                      |
| Bars to slide along            | `shared/bar-strip`         | One slider. A very tall bar is cut with a slanted break                                                                                                                                                                        |
| A category and its amount      | `shared/category-line`     | 40px painted tile, a 4px bar against the largest, the share where the screen says it                                                                                                                                           |
| A record, opened               | `records/record-detail`    | The same sheet from Home, Activity and search: facts, every time it happened, Worth it, Delete and Edit                                                                                                                        |
| Toast                          | `lib/toast`, `ui/sonner`   | White in light, raised in dark. One line with no full stop and at most one button. 5 seconds, or 10 with a button. Over a full screen sheet, or one with number keys: at the top, or hidden until it closes if it has a button |
| Sheet                          | `shared/responsive-sheet`  | From the bottom on a phone, a dialog from `lg`. 20px title, a 44px × on `surface`                                                                                                                                              |
| Confirm                        | `shared/confirm-dialog`    | Only for what cannot be undone. Anything else happens at once, with Undo in the toast                                                                                                                                          |
| Buttons in a sheet             | `size="main"`              | 52px, 16px text. The wider one on the right is what the sheet is for                                                                                                                                                           |
| A choice that is on            | `chosen`                   | Soft violet, violet words and a violet line. Never a solid fill                                                                                                                                                                |
| Empty and failed               | `EmptyState`, `ErrorState` | 56px tile, 20px title, one line, one button                                                                                                                                                                                    |

Deleting is `useRemoveRecords`, so it reads and undoes the same everywhere.
