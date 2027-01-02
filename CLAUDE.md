# Project: "Paisa" — Mobile-first Expense Tracker (web app)

## Product

A personal finance web app inspired by the Android app "MyMoney — Track Expense & Budget".
Simple, fast, no clutter. Users log income/expenses/transfers across multiple accounts,
set monthly category budgets, and view clean analysis charts.
Primary device: phones (360–430px wide). Must also look good on tablet/desktop.

## Tech stack (do not deviate without asking)

- Next.js 15+ (App Router, TypeScript strict, Server Components + Server Actions)
- Supabase running LOCALLY via Supabase CLI (`supabase start`), Postgres + Auth
- @supabase/ssr for server/client/middleware clients
- Tailwind CSS v4 + shadcn/ui (Radix) components
- vaul (bottom sheet drawers), recharts (charts). Icons are Hugeicons, stroke
  rounded, imported only from `src/components/icons.tsx`: one family, one
  weight, and the names stored on accounts and categories map there.
- react-hook-form + zod (forms & validation). Dates are our own
  helpers in `src/lib` over `Intl`, with no date library
- next-themes (light/dark/system)
- Typography: Manrope via next/font. Text people read is 14px or larger;
  12 is for tab labels and chart ticks only. Current scale: docs/design-system.md.
- sonner (toasts), through `src/lib/toast.ts` only. Paisa is online only. The
  one service worker, `public/sw.js`, receives what the phone's share sheet sends and holds a
  shared receipt until `/share` reads it, and shows bill reminders; it never
  caches a page or a file.
- web-push sends bill reminders: 9 am the day before, one a day, for recurring
  expenses and card bills. The database decides who hears what
  (`reminders_due`, the same rules as Home's Coming up: change both) and calls
  `/api/reminders`. A device is tied to its sign-in. See docs/reminders.md.
- tesseract.js reads a shared receipt on the phone, only on `/share`. The
  installed app downloads it once in the background (`share-worker.tsx`). The
  picture is never uploaded, saved or logged. Its files are copied to
  `public/ocr` by `scripts/copy-ocr.mjs` before dev and build.
  From what it read, only the name and the card's last four digits are looked
  up (`receiptHints`): the category that name had last, else a well-known
  shop's (`lib/receipt/match.ts`), and the account those digits were saved to
  before. A card not seen yet is asked about, never put on the usual account,
  and remembered on Save in `sms_account_hints`, shared with bank SMS.
- @react-pdf/renderer (PDF export)

## Engineering rules

- Money is stored as BIGINT in minor units (paise/cents). Never use floats for money.
  Format only at display time using the user's currency symbol + decimal places.
- Every table has user_id and Row Level Security: user can only access own rows.
- All mutations go through Server Actions validated with zod; return typed results
  { ok: true, data } | { ok: false, error }. Show errors via toast.
- A read that gets no answer is asked once more, on every screen, by
  `lib/supabase/ask-again.ts`; a write never is. A new database function that
  only reads is `stable` and goes in its `READ_FUNCTIONS`.
- Generate DB types with `supabase gen types typescript --local > src/types/database.ts`
  after every migration. No `any`.
- Folder structure:
  src/app/(auth)/... login, signup, forgot-password
  src/app/(app)/... home, records, analysis, budgets, accounts, categories, settings
  src/components/ui shadcn primitives
  src/components/<feature> feature components
  src/lib/supabase server.ts, middleware.ts
  src/lib/money.ts parse/format helpers (minor units <-> display)
  src/actions/<feature>.ts server actions
  supabase/migrations SQL migrations (never edit DB by hand)
- Use optimistic UI (useOptimistic) for add/edit/delete of records.
- Keep components small; colocate feature logic.
- After a mutation, `router.refresh()` as usual. `RefreshWake` in the app
  layout makes sure the answer is drawn at once: React can leave it waiting
  until something else on the screen changes. Remove it only if
  e2e/pay-now.spec.ts still passes without it.

## Design ambition

- Home and Add Record are the signature screens. Each needs one memorable
  idea.
- Prototypes may break the visual rules below, but never the accessibility,
  money or security rules. Once the user approves one, update the rules here
  to match before building it.
- Motion should explain a change: saving, switching month, a balance
  updating. Keep it quick and respect `prefers-reduced-motion`.

## Mobile-first UX rules (non-negotiable)

- Design at 360px first, then scale up. No horizontal scroll anywhere.
- Viewport: width=device-width, initial-scale=1, viewport-fit=cover.
  Respect env(safe-area-inset-*) for the dock and sheets (iPhone notch/home bar).
- Tap targets ≥ 44×44px. Inputs ≥ 16px font (prevents iOS zoom).
- Amounts never raise the device keyboard (`inputMode="none"`); never rely
  on hover.
- Navigation: below `lg`, a floating bar with Home, Activity, Insights and
  More, each an icon with its name under it, and beside it a round Add
  button. The current tab sits in a soft violet capsule. From `lg` it is a
  left sidebar listing every section, with "Add record" at the top. The
  URLs are older than the names: Activity is `/records`, Insights is
  `/analysis`. `src/lib/nav.ts` is the one list behind the bar, the
  sidebar, More and the command palette.
  A tab answers its tap at once (`layout/at-once.tsx`): it lights up, and
  one not on the phone yet shows its real title over its last shapes
  (`tab-shape.tsx`, whose widths are the page's). More is drawn whole, so it
  asks the server for nothing: a figure on it would bring the wait back. A
  `Link` to a tab from the bar, sidebar or header carries `<TabPending />`.
- Home (`/home`) is where a signed-in user lands. One violet card says what
  is left to spend, what a day may cost and the month as bars; with no budget
  it says the balance instead. Under it: the balance, Add again (one tap
  saves, with Undo), Coming up (Mark paid for a recurring bill), Where it
  went and Recent. It adds no number of its own: `spendable`, `monthOutlook`
  and the rules behind `dueSoon` are shared with Accounts, Budgets and
  Recurring, so no two screens can disagree. It says "safe" only while
  that is true: `overspent` (more out than in, never before a salary still due)
  adds a line under the card and drops the word. Bills after the month ends
  are totalled apart from this month's. A saved amount flies into its
  day's bar (`home/landing.tsx`); nothing else on the screen moves unasked.
- Activity (`/records`) is a month: its name as the title (tap for any other
  month), three totals that are also the filter by type, a bar for each day
  that goes to it, and the ledger. Its parts are in `components/activity`.
  Search takes the header's place, looks in every month, and saves a record
  typed amount first ("250 chai"). It is the app's one search.
- Insights (`/analysis`) is one period and one side: the period is the title
  (tap for a week, month, year or range, each with what was spent), Spent and
  Received are the switch, and under them one sentence, the average day and
  the change since the period before. Under 5% is "About the same". Then where
  it went, day by day, the balance and the tags. Every row opens Activity on
  exactly the records it was added up from. Replay plays where it went from
  the first day: categories grow and pass each other, and its strip slides to
  any day. It never starts by itself.
- Budgets (`/budgets`) is a month in one card (what is left, a day's money,
  how it ends, the month's limit), then every category worst first under one
  day line. Slid ahead, each bar grows to where this pace and the bills still
  to come take it (`lib/budget-days.ts`, the same sum as `monthOutlook`) and
  the heading says how many would be over. "Ahead of the month" means the
  budget would run out at this pace, so a paid rent never says it.
- A group (`/groups/[id]`) is made for up to fifteen people: a bar each
  (`BalanceChart`, one slider), at most three payments to settle up, yours
  first, then its bills by day. Every balance opens how it adds up. Whatever
  is used once in a while is behind the header's More button. The payments
  are the fewest there can be (`suggestPayments`).
- A group's bill is added on the screen Add Record is on (`EntryScreen` and its
  parts), with people where the categories were: everyone is in until tapped
  out. Above six they are one button. Only amounts that differ are typed, the
  blanks share the rest (`divideBill`), and an edit opens the split the way it
  was made. Its line is `billStatus`. Closing keeps the bill, with Resume.
  On both screens spacing that tightens where there is little height is
  `short:` (globals.css), which knows a laptop's dialog from its window.
- A payment in a group counts once whoever got it says "Got it"
  (`WaitingPayments`). Until then no balance moves, and what is suggested to
  pay comes from `netsOnceArrived`, so it is not asked for twice. With nobody
  to ask, a name only, it is confirmed at once.
- A UPI ID belongs to a name in a group (`set_split_upi`), rupees only, and
  goes when the name changes hands. `UpiCard` copies it and draws its code
  (`QrCode`, with uqr), on the phone and always dark on white.
- A header whose title is a stretch of time is `TitleHeader` (Activity,
  Insights; Budgets keeps its name and has the month under it). A total that is also a button is `TotalChip`, bars to slide along
  are `BarStrip` with `useBarSlide`, and a category with its amount and bar is
  `CategoryLine`. A figure that changes when the period does counts there with
  `RollingAmount` (its digits roll), and its bars grow from the old size.
- One record row (`RecordRow`) and one record sheet (`RecordDetail`) on Home,
  Activity and search. A row that can be deleted is a `FoldRow`, and the
  delete calls `willLeave` first, or it will not fold. Holding a record picks it and starts choosing several;
  a mouse gets the menu. Deleting is `useRemoveRecords`, with Undo.
- Say it in a toast when it can be undone or only needs reading; ask in a
  `ConfirmDialog` only for what cannot be undone. A toast is one line with no
  full stop and at most one button. After a form it is the name and what
  happened: "Dinner added", "Dinner saved", "Dinner deleted". `toast` in `lib/toast.ts` sets how long it
  stays. It is white in the light theme and dark in the dark one. While Add
  Record or a sheet with number keys is open a toast is never over the keys:
  one with a button waits behind it, any other shows at the top (globals.css).
- A category's tile is painted wherever it appears (`<Tile tinted>`, colours
  from `lib/category-tints.ts`); every other tile is neutral. The queries
  already return the colour to draw (`paintCategories`, `getTintOf`), so a
  screen never works one out.
- A choice that is on is `chosen`: soft violet with a violet line. A sheet's
  own buttons are `size="main"` (52px). Both are in docs/design-system.md.
- Closing a sheet and then changing the address goes through `closeThen`, or
  the step Back takes would undo the change.
- Forms open as bottom sheets (vaul) on mobile, centered dialogs on desktop.
  Add Record is the exception: full screen on phones (`FullScreenSheet`).
  Its head is the violet: the type pills, a large centred amount, one line
  saying what the record does, and the note. Under it the first seven
  categories in the user's own order, never reordered, then All; one row of
  three buttons (account, date with the time in its panel, details); the
  keypad; and Save & new beside Save. It fits 360 by 640 without scrolling;
  e2e/add-record.spec.ts holds that and the rules below.
- Its date panel is `WhenPanel`, shorter than the others: Today, Yesterday,
  the month, then the time beside Done. Picking a day closes it.
- That one line is `entryStatus` in `src/lib/entry-status.ts`. Errors and
  warnings go there too, so nothing on the screen moves when one appears.
- A note written before picks the category it had last (`note_memory`), until
  one is picked by hand.
- Add Record never asks before closing. What was typed is kept, and the
  toast's Resume puts it back. A save that fails after its entry has left the
  screen is offered back the same way, as the edit or the new record it was,
  once no other entry is open. A save never touches an entry but its own.
- On Add Record the phone's Back closes the panel on top, then the screen,
  never the app: `useBackLayer`. Each layer's history step is made by the
  tap that opens it, because Chrome on Android skips steps no tap made.
- Amounts are entered on the in-app keypad (`shared/amount-keypad.tsx`):
  digits, one point and ⌫, never a sum. Add Record and the budget sheets show it always; every
  other amount field (`AmountDisplay`, `AmountInput`) docks it up from the
  bottom while focused on a touch screen, with Done. A physical keyboard
  still types into any amount field.
  `AmountInput` is drawn with its commas (2,14,000) and holds plain digits.
- A sheet's description is one sentence with no full stop. Two sentences keep
  theirs.
- A required field is marked with `*` on its label (and `aria-required`);
  an optional one is marked with nothing. No field is labelled "Optional".
- Selects are `src/components/ui/select.tsx`, never a native `<select>`:
  the OS list knows nothing about the radii, the hairlines or the 44px
  floor. Every date is chosen through `src/components/shared/date-picker.tsx`:
  `DatePicker` (one day), `DateTimePicker` (a day and a time) and
  `DateRangeField` (preset pills plus a From and To pair). Each is a
  field card that opens the same panel (a bottom sheet on phones, a
  popover beside the field from `lg`): the field's name and the chosen day
  in words, with a keyboard button that swaps them for the date typed as
  digits with the slashes drawn for you (15112026 is 15/11/2026), the one `Calendar`
  (`shared/calendar.tsx`, the user's week start, a month and year view,
  arrow keys), an optional `TimeInput` (digits plus AM/PM), and Today,
  Clear and Done. No native `type="date"`, `type="time"` or
  `datetime-local` anywhere, and no calendar drawn anywhere else.
- `PageHeader` is the default header: title, the screen's own action, search
  and the profile. Its `description` is for a fact ("Weekly on Thu"), never
  for saying what the title says. What a screen adds is a
  `HeadingButton` on its list, never a second plus in the header. A screen may have its own
  header if search and the profile stay reachable. A detail screen starts
  with its back link. Home's title is the month, with arrows to step it.
- Every button has the `control` radius, primary included. Pills are for
  choices: `SegmentedControl`, filters, suggestions, weekday pickers.
- The currency symbol takes the figure's own colour and weight at 0.8 of
  its size, everywhere: `amount-unit` in globals.css, nothing per screen.
- A figure that starts a line or a card takes `amount-lead`, so a 1 leaves no
  gap after the ₹. Figures stacked in a column stay tabular.
- The phone's status bar is `status-bar.tsx`: the colour of the page under it
  in Paisa's own theme, violet over Add Record. No screen exports `themeColor`.
- A transfer names both accounts and a budget its category in full: where
  they do not fit, the second account or the figures take the next line.
- Empty states are `EmptyState` with an icon tile and, wherever there is a
  next step, one action.
- Repeating records are made and managed on Recurring alone, through
  `RuleSheet` and `createRecurringRule`. Add Record takes one record and
  has no repeat option, and editing a record never edits its rule. A rule
  whose first date has arrived posts it as it is created.
- `pt-safe` / `pb-safe` set the whole padding on their side; never pair
  one with a `py-*`, `pt-*` or `pb-*`. Where a side needs both, write
  `pt-[max(0.5rem,env(safe-area-inset-top))]`.
- No em dash in any user-facing string. Use a full stop, a colon or a
  comma; a sentence that needs an em dash usually wants to be two.
- Space (padding, margin, gap) is a multiple of 4px: 4, 8, 12 or 16 inside a
  component, 8, 16, 24 or 32 between groups. 2px is allowed to nudge text.
  `src/lib/spacing.test.ts` checks it and lists the few exceptions. Sizes are
  not space: a tap target stays 44px.
- Never put a margin on a child of a `space-y-*` stack. Tailwind v4 emits
  those gaps at zero specificity, so the child's margin silently wins and
  the gap collapses. Let the stack own the vertical gap.
- Use `100dvh`, not `100vh`. Sticky headers with month switcher.
- A sheet that a screen only opens on a tap is loaded with `lazySheet`, after
  the screen. A screen with its own data has a `loading.tsx` with its real title;
  Home, Activity, Insights and Budgets have none (the dock prefetches them).
- A `loading.tsx` is a `ScreenSkeleton` with that screen's own parts, in its
  order (`HeroShape`, `RowsShape`, `GridShape`...). A list with detail pages
  keeps its `page.tsx` and `loading.tsx` in a `(list)` folder, or the detail
  would open on the list's shapes. What hides behind a row has `data-behind`.
- Skeleton loaders, empty states with a clear call-to-action, and swipe-friendly lists.
- Accessible: semantic HTML, aria-labels on icon buttons, visible focus, AA contrast in both themes.
- Default currency ₹ (INR), user-changeable.
- Colour comes from tokens, never from a literal: `grep -rn "#" src/components`
  must find nothing. Violet is the main accent and means _selected_ or _do
  this_. Green, red and amber say how the money is doing (in, over, nearly
  used) and always sit beside an icon or words.
  `src/lib/tokens.test.ts` checks every pair against AA in both themes.
  Text uses `text-text` and `text-text-secondary`.
  The images that cannot read a variable (the manifest, `themeColor`, the OG
  card, the splash and the app icons) take the hex from `src/lib/brand.ts`,
  or write it out.
- Radii come from the family: `hero` 24, `card` 16, `toast` 14, `control` 12,
  `segment` 22 (pills), `dock` 32, `sheet` 24, `dialog` 20. There is nothing
  else; `rounded-lg`/`rounded-xl` belong to no size here.
- Depth, gradients, blur and filled colour are allowed where they serve the
  screen, as tokens, and never at the cost of AA contrast or smooth scrolling.
- Every signed-in screen is white cards on a soft page (`PageShell`, `Card`,
  `ListCard`): one card a group, 8px between them (`space-y-2`), a `Section`
  heading over each, and flat violet. "Minimal" here means calmer and better
  grouped, with nothing taken away.
- A screen leads with its figure as a sentence, the number and then the words
  that say what it is: "₹5,496 left to spend". `HeroStat` does this, as
  the screen's first card; its `label` is those words.
- Amounts render through `<Amount>`, never `formatMoney` called inline. It
  sets the currency symbol and the paise a size down from the digits, honours
  the user's "Show paise in lists" preference, and always leaves the exact
  figure in the accessibility tree. `formatMoney` stays correct for strings:
  toasts, aria-labels, chart tooltips.
- Comparing categories is ranked bars (`CategoryLine`), largest first, the
  share written out. Not a donut: it needs a colour per slice and a key.
- Reuse the shared components for controls and ordinary lists:
  `PageHeader`, `PageShell`, `HeroStat`, `Section`, `ListRow`, `LinkRow`,
  `Card`, `ListCard` (`CARD` and `LIST_CARD` for a link or a sorted list),
  `SearchInput`, `ActionRow`, `Facts`, `Fold`, `Initials`, `Tile`, `TilePicker`, `FieldCard`,
  `SegmentedControl`, `ProgressBar`, `DayCard`, `DatePicker`, `DateRangeField`,
  `Stepper`, `Pill`, `StickyActionBar`, `EmptyState`, `EmptyNote`,
  `ErrorState`,
  `ConfirmDialog`, `BrandMark`, `SheetActions` (a form sheet's Cancel and
  save buttons), `FormError`, `Spinner`, `Glide` (the chosen
  one slides over), `DrawnCheck`, `FaceStack`, `ProgressButton`, `HoldButton`, and the `Select` and dropdown-menu
  primitives. If a screen needs something one of these nearly does, change
  the shared one. A signature screen may have its own layout and components.
- How wide a screen is belongs to the screen: `<PageShell>` is 768px for
  anything you read down and `width="wide"` (1200px) for the bento grids on
  Budgets and Accounts. Home and Insights are wide, capped at 1040px. The app shell sets no width.
- Every action on a row is reachable three ways — swipe, long-press or
  right-click menu, and a visible control. Nothing lives only behind a
  gesture. Right is always Edit and left always Delete. The card a row
  is in has `row-edges` (`ListCard` does), so the button fills to its edge.
