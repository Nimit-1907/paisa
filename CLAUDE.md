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
- react-hook-form + zod (forms & validation), date-fns (dates)
- next-themes (light/dark/system)
- Typography: one family, Manrope, via next/font, at 500, 600 and 800 and no
  other weight. Sizes are 12, 14, 16, 18, 20, 28 and 40 (56 for the Add
  Record amount). 12 is for tab labels and chart ticks only. 800 is for page
  and sheet titles. See docs/design-system.md.
- sonner (toasts). Paisa is online only. The one service worker,
  `public/sw.js`, receives what the phone's share sheet sends and holds a
  shared receipt until `/share` reads it; it never caches a page or a file.
- tesseract.js reads a shared receipt on the phone, only on `/share`. The
  picture is never uploaded, saved or logged. Its files are copied to
  `public/ocr` by `scripts/copy-ocr.mjs` before dev and build.
- @react-pdf/renderer (PDF export)

## Engineering rules
- Money is stored as BIGINT in minor units (paise/cents). Never use floats for money.
  Format only at display time using the user's currency symbol + decimal places.
- Every table has user_id and Row Level Security: user can only access own rows.
- All mutations go through Server Actions validated with zod; return typed results
  { ok: true, data } | { ok: false, error }. Show errors via toast.
- Generate DB types with `supabase gen types typescript --local > src/types/database.ts`
  after every migration. No `any`.
- Folder structure:
  src/app/(auth)/...      login, signup, forgot-password
  src/app/(app)/...       home, records, analysis, budgets, accounts, categories, settings
  src/components/ui       shadcn primitives
  src/components/<feature>  feature components
  src/lib/supabase        server.ts, client.ts, middleware.ts
  src/lib/money.ts        parse/format helpers (minor units <-> display)
  src/actions/<feature>.ts  server actions
  supabase/migrations     SQL migrations (never edit DB by hand)
- Use optimistic UI (useOptimistic) for add/edit/delete of records.
- Keep components small; colocate feature logic.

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
- Home (`/home`) is where a signed-in user lands: available balance with the
  month ribbon, what is left to spend, received and spent, bills due, the
  usual adds, where it went, and the last few records. It adds no number of
  its own: `spendable`, `monthOutlook` and `dueSoon` are shared with
  Accounts, Budgets and Activity, so no two screens can disagree.
- "Left" is the budget's word: Home and Budgets say it through
  `budgetLeftLabel`, "left to spend" under a whole-month limit and "left in
  budgets" when only some categories have one. Activity leads with what was
  spent, never with income less spending. "Due soon" is `DUE_SOON_DAYS`, the
  same seven days on Home, Activity and Recurring.
- Forms open as bottom sheets (vaul) on mobile, centered dialogs on desktop.
  Add Record is the exception: full screen on phones (`FullScreenSheet`),
  the type pills in the header, then a large centred amount with the note
  under it, a strip of category icons ending in All, one row of pills
  (account, date, time, payee and tags), the keypad, and Save full width at
  the bottom. It fits 360 by 640 without scrolling; e2e/home.spec.ts checks.
- Amounts are entered on the in-app keypad (`shared/amount-keypad.tsx`):
  digits, one point and ⌫, never a sum. Add Record shows it always; every
  other amount field (`AmountDisplay`, `AmountInput`) docks it up from the
  bottom while focused on a touch screen, with Done. A physical keyboard
  still types into any amount field.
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
- Every screen's header is `PageHeader`, and it is the same everywhere: the
  title with a one-line `description` (required, short enough to read whole
  at 360px), the screen's one own action if it has one, search, and the
  profile. A detail screen starts with its back link. Home's title is the
  month, with arrows to step it.
- Every button has the `control` radius, primary included. Pills are for
  choices: `SegmentedControl`, filters, suggestions, weekday pickers.
- The currency symbol takes the figure's own colour and weight at 0.8 of
  its size, everywhere: `amount-unit` in globals.css, nothing per screen.
- Empty states are `EmptyState` with an icon tile and, wherever there is a
  next step, one action. Illustrations are for 404 only.
- Repeating records are made and managed on Recurring alone, through
  `RuleSheet` and `createRecurringRule`. Add Record takes one record and
  has no repeat option, and editing a record never edits its rule. A rule
  whose first date has arrived posts it as it is created.
- `pt-safe` / `pb-safe` set the whole padding on their side; never pair
  one with a `py-*`, `pt-*` or `pb-*`. Where a side needs both, write
  `pt-[max(0.5rem,env(safe-area-inset-top))]`.
- No em dash in any user-facing string. Use a full stop, a colon or a
  comma; a sentence that needs an em dash usually wants to be two.
- Never put a margin on a child of a `space-y-*` stack. Tailwind v4 emits
  those gaps at zero specificity, so the child's margin silently wins and
  the gap collapses. Let the stack own the vertical gap.
- Use `100dvh`, not `100vh`. Sticky headers with month switcher.
- Skeleton loaders, empty states with a clear call-to-action, and swipe-friendly lists.
- Accessible: semantic HTML, aria-labels on icon buttons, visible focus, AA contrast in both themes.
- Default currency ₹ (INR), user-changeable.
- Colour comes from tokens, never from a literal: `grep -rn "#" src/components`
  must find nothing. The ground is white (near-black in dark), and there is
  one accent, violet. It means *selected* or *do this*: the current tab, a
  chosen pill, the main button, a progress fill. Green, red and amber say how
  the money is doing (in, over, nearly used) and always sit beside an icon or
  words. Spending itself is plain text: it is the ordinary case.
  `src/lib/tokens.test.ts` checks every pair against AA in both themes.
  Text uses `text-text` and `text-text-secondary`.
  The images that cannot read a variable (the manifest, `themeColor`, the OG
  card, the splash and the app icons) take the hex from `src/lib/brand.ts`,
  or write it out.
- Icon tiles are neutral. Accounts, categories and goals still store one of
  the sixteen tints in `src/lib/tokens.ts`; nothing paints them and no form
  asks for one. Do not bring them back as decoration.
- Radii come from the family: `hero` 20, `card` 16, `toast` 14, `control` 12,
  `segment` 22 (pills), `dock` 32, `sheet` 24, `dialog` 20. There is nothing
  else; `rounded-lg`/`rounded-xl` belong to no size here.
- Few boxes. A panel is `bg-surface` with no border; a list is rows on the
  page with a hairline between them, never a card around them. The only
  filled block of colour in the app is Home's hero (`bg-hero`).
- `shadow-float` is the one shadow, for what floats: the bar and Add. No
  glass, blur, noise or gradient. `pressable` is the press: a slight give.
- A screen leads with its figure as a sentence, the number and then the words
  that say what it is: "₹5,496 left to spend". `HeroStat` does this; its
  `label` is those words.
- Amounts render through `<Amount>`, never `formatMoney` called inline. It
  sets the currency symbol and the paise a size down from the digits, honours
  the user's "Show paise in lists" preference, and always leaves the exact
  figure in the accessibility tree. `formatMoney` stays correct for strings:
  toasts, aria-labels, chart tooltips.
- Comparing categories is ranked bars (`CategoryBars`), largest first, the
  share written out. Not a donut: it needs a colour per slice and a key.
  The first five show, and the rest open in place.
- A chart says a thing once. On Insights a month's days are the calendar and
  any other period's are bars, never both; spending is drawn in violet.
- Screens are built from the shared components, not from fresh markup:
  `PageHeader`, `PageShell`, `HeroStat`, `SectionHeader`, `ListRow`, `Card`,
  `ListCard`, `HeroCard`, `Tile`, `TilePicker`, `FieldCard`,
  `SegmentedControl`, `ProgressBar`, `DatePicker`, `DateRangeField`,
  `Stepper`, `Pill`, `StickyActionBar`, `EmptyState`, `ErrorState`,
  `ConfirmDialog`, `BrandMark`, and the `Select` and dropdown-menu
  primitives. If a screen needs something one of these nearly does, change
  the shared one.
- How wide a screen is belongs to the screen: `<PageShell>` is 768px for
  anything you read down and `width="wide"` (1200px) for the bento grids on
  Analysis, Budgets and Accounts. The app shell sets no width.
- Every action on a row is reachable three ways — swipe, long-press or
  right-click menu, and a visible control. Nothing lives only behind a
  gesture.
