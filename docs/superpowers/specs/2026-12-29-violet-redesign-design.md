# Paisa redesign ("Phase 15"): design

Date: 2026-12-29
Status: the owner said to build it all and continue until done (2026-12-29)
Visual reference: https://claude.ai/artifact/Jc1J6mbTJVBZXf5HLZ4ZEA (kept out
of the repo: it is a throwaway page, not code to build on). Where this document and
the mock disagree, this document wins; where this document is silent, the
mock is the answer.

## 1. Intent

Replace Paisa's Phase 14 look (hard ink borders, offset shadows, Bricolage
headings, sixteen tints) with the look the owner approved piece by piece in
the mock on 2026-12-28 and 29: a white ground, one violet accent, Hugeicons
line icons, a floating tab bar, pill tabs, and a new Home dashboard.

Why: the owner wants the app to feel modern and premium, in the manner of
the AboutMoney app, and judged the current look dated. The mock scored 78
of 100 in a self-audit; the points still missing (production readiness,
accessibility on a real device, real speed) only exist in the real app.

## 2. Goals, non-goals, anti-goals

Goals
- Every one of the app's 31 routes renders in the new look, light and dark.
- A new Home dashboard is the screen a signed-in user lands on.
- No existing feature is lost. Everything the app does today still works.
- AA contrast for all text in both themes, tap targets of 44px or more,
  no horizontal scroll at 360px, all proven by tests that run in CI.

Non-goals
- No database changes. No new tables, columns, RPCs or migrations.
- No new product features beyond Home, the month ribbon on it, and a
  Payees list. Things the mock only simulates (PDF export, backup files,
  sign-in) already exist for real and keep their real behaviour.
- No change to the tech stack named in CLAUDE.md, except the icon library.
- No deploy. Branches are pushed; deploying needs a fresh go-ahead.

Anti-goals (these would make it a failure even if it "works")
- A half-migrated app on `main`: old shadows on one screen, violet on the
  next.
- Any hard-coded colour in a component. Tokens only, as today.
- Losing the things Phase 14 got right: keyboard access, the command
  palette, desktop detail panes, swipe plus menu plus visible control for
  every row action, real `<button>` and `<a>` elements.
- Copying the mock's code. The mock is one HTML file that redraws screens
  from strings. It is a picture, not an implementation.

## 3. Constraints

- Stack stays: Next.js App Router, Supabase, Tailwind v4, shadcn/Radix,
  vaul, recharts, react-hook-form + zod, date-fns, next-themes, sonner.
- Money stays BIGINT minor units; amounts render through `<Amount>`.
- Categories and accounts store an icon **name** (text, Lucide names such
  as `utensils`) and a `tint`. Both columns stay. `src/lib/icons.ts` keeps
  accepting the stored names and maps each to a Hugeicons icon. The picker
  keeps offering the same set of names.
- `src/lib/tokens.ts` mirrors the palette and `tokens.test.ts` checks every
  pair against AA. That mechanism stays and is updated, never bypassed.
- Work starts from `feat/weekly-recap`, the tip of the unmerged stack
  (bulk actions, category merge, budget rollover, calendar, weekly recap),
  because the redesign restyles all of those. [my call]
- 53 unit test files and an e2e suite exist. They must pass at the end of
  every stage, updated where a label or control legitimately changed.

## 4. Approaches considered

A. One branch, everything at once. Simple to reason about, but weeks of
   work with nothing reviewable, and `main` cannot take any of it early.

B. A stack of branches, one layer at a time (chosen). Foundation first
   (tokens, fonts, icons), then the shell, then shared components, then
   screens in groups. Because screens are built from the shared components
   (CLAUDE.md requires it), most of the app changes when layers 1 to 3
   land, and each later branch is small. The stack merges to `main`
   together at the end, so `main` is never half old and half new.

C. Both looks side by side behind a setting. Lets the owner compare in the
   real app, but doubles every component and leaves a permanent second
   theme to delete. The mock already did the comparing.

Chosen: B. The owner picked "build it in the real app" and left the method
to the builder; B is the method that keeps the anti-goal (a half-migrated
`main`) impossible while still giving reviewable steps.

## 5. What the owner decided

These came from the owner directly, in the mock rounds or as answers to
questions. They are not open.

| Decision | Value |
| --- | --- |
| Themes | Light and dark both stay, plus system. |
| Main tabs | Home, Activity, Insights, More. Round Add button beside the bar. |
| Names | "Records" becomes "Activity". "Analysis" becomes "Insights". |
| Budgets, Accounts | Move under More. Home links straight to both. |
| Icons | Hugeicons, stroke rounded (`@hugeicons/core-free-icons`), 1.5 stroke. |
| Tab bar | Floating rounded bar, four labelled tabs, separate round Add. |
| In-screen tabs | Separate pills. Selected is solid violet. |
| Accent | One violet. No second accent colour. |
| Add record | The layout in the mock (section 8). |
| Selected state | Violet everywhere: tabs, pills, chips, chosen category. |

Rejected along the way, so do not reintroduce: bold flat colour fields, a
pure black and white look, several accent colours, two-tone (duotone)
icons, solid filled icons, a dark floating dock with icon-only tabs, a
flat full-width tab bar, a grey track with a white sliding segment.

## 6. Tokens

Light | Dark
- background `#FFFFFF` | `#0E0C15`
- surface (panels, inputs, tiles on white) `#F6F5FA` | `#17141F`
- surface-2 (icon tiles, pills that are off) `#ECEAF4` | `#221E2D`
- line `#E6E3EE` | `#2D283A`
- track (progress, steppers) `#DDD9EA` | `#322C42`
- mute (dashed lines, disabled marks) `#C6C1D6` | `#4F4963`
- text `#16131F` | `#F2F0F7`
- text-secondary `#5F5A72` | `#A9A3BA`
- accent `#6548F0` | `#A796FF`
- accent-soft `#EEEBFF` | `#2A2350`
- on-accent `#FFFFFF` | `#0E0C15`
- positive `#08704B` | `#5AD19C`, soft `#E1F4EB` | `#14321F`
- negative `#C2322B` | `#FF9186`, soft `#FCEAE8` | `#3B1C19`
- warning text `#8A5000` | `#F2BA57`, bar `#E0A030` | `#F2BA57`
- hero (Home card only) `#6548F0` | `#2B2362`, hero text `#FFFFFF` | `#F2F0F7`
- dock `#FFFFFF` | `#221E2D`

Rules that replace Phase 14's
- Ground is white. Panels are a soft fill with no border. Lists sit on the
  ground with hairline dividers, not inside cards.
- One filled accent block per app: the Home hero. Every other screen leads
  with a plain large figure followed by plain words ("₹5,496 left to
  spend"). This "figure sentence" is the app's signature.
- No `accent-lg`, `accent-sm` or `pressable`. They are deleted.
- Shadows only where something floats: the tab bar, sheets, dialogs.
- Colour carries meaning only: green for money in, red for over budget,
  amber for nearly used, always with an icon or words.
- Radii: hero 20, panel 16, control 12, pill 22 (full), sheet 24, dialog
  20, dock 32.
- Type: one family, Manrope, weights 500, 600 and 800 only, sizes 12, 14,
  16, 20, 28, 40 (56 for the Add amount). 12 is for tab labels and chart
  ticks. The currency symbol stays at 0.8 of its figure. Inter and
  Bricolage Grotesque are removed. [my call: the mock was approved in
  Manrope]
- The sixteen tints stop being shown. Icon tiles are neutral
  (`surface-2`, text-coloured icon). The `tint` column and its values stay
  in the database and in exports; the tint picker leaves the forms. [my
  call: the owner approved the mock without coloured tiles and declined
  "coloured icons" when offered]

## 7. Shell

- Phones and tablets: a floating bar 10px above the safe area. White pill,
  64px tall, radius 32, hairline ring and a soft shadow. Four tabs, each a
  24px icon over a 12px label. The current tab sits in an `accent-soft`
  capsule with accent-coloured icon and label. A separate 64px round
  accent button holds Add. Replaces `layout/dock.tsx`.
- From `lg`: the existing left sidebar, restyled. Logo and wordmark, a
  full-width "Add record" button, the four tabs, then Plan (Budgets,
  Recurring, Goals), Money (Accounts, Investments, Lent and borrowed),
  Organise (Categories, Settings).
- Logo: a rounded square in accent with a white rounded bar and a white
  coin that together read as "P" (see `Mark` in the mock source). It
  replaces the current mark everywhere, including the manifest icons, the
  OG image and the splash. Those four places write the hex out, as today.
- `PageHeader` keeps its contract (title, one-line description, one own
  action, search, profile). Titles are 20px/800. Home's header shows the
  month name with previous and next arrows in place of a title.
- Routes keep their URLs (`/records`, `/analysis`). Only labels change. A
  new `/home` route is the signed-in landing page. [my call: renaming URLs
  breaks bookmarks, the share target and tests for no visible gain]

## 8. Screens

New
- **Home** (`/home`). Top to bottom: the hero (available balance as a
  figure sentence, one line about accounts and the card due date, the
  month ribbon); the budget panel (left to spend, bar, one per-day
  sentence, the worst over-budget category); received and spent; one row
  for bills due this week; "add again" chips; "Where it went" (comparison
  sentence plus top three categories, links to Insights); the four latest
  records.
- **Month ribbon.** One bar per day of the month for everyday spending
  (rent and bills excluded, bill days marked with a dot), a dashed line at
  the daily budget, tap or drag to read a day. It is a slider to assistive
  tech. Only on Home and the landing page.
- **Payees.** Who is paid most, built from the existing payee field. Under
  More.

Changed in layout, not only in style
- **Add record.** Close and the Expense / Income / Transfer pills in the
  header. A large centred amount, with the payee or note as a borderless
  line under it. A sideways strip of round category icons, most used first,
  "All" last opening the full grid. One row of chips: account, date, tag.
  A borderless keypad. One full-width "Save expense" button at the bottom.
  It must fit 360 by 640 without scrolling. It still remembers the last
  category and account and guesses the category from the payee. Existing
  extras (quick entry, payee and tags sheet, worth-it toggle) stay
  reachable from this screen; where they go is the builder's call.
- **Activity** (was Records). Month switcher, search with a Filters button
  beside it, the four type pills, then the list on the ground. A "Select"
  action in the header for the existing bulk actions.
- **Insights** (was Analysis). Week / Month / 6 months pills. The lead
  card states the pace as a sentence where the app already computes it.
  Categories are ranked bars. The existing calendar and weekly recap keep
  their places.
- **More.** Grouped rows: Plan, Money, Organise, Your data, App.
- **Accounts.** Leads with net worth and a five-line breakdown, then the
  list.

Restyled only (same structure, new components)
- Budgets, Categories, Recurring and its detail page, Goals and goal
  detail, Investments, Holdings, Growth, Lent and borrowed, Import,
  Export, Settings, About, Share, Onboarding, Login, Signup, Forgot and
  Reset password, the marketing pages, 404, the dev style guide.

Shared components: each keeps its name and props where it can, and changes
its look. `SegmentedControl` renders pills. `HeroStat` renders the figure
sentence, with a filled variant used by Home alone. `ListRow`, `ListCard`
and `Card` lose borders per section 6. `Tile` is neutral. `TintPicker` is
removed from forms. `Pill`, `ProgressBar`, `FieldCard`, `Stepper`,
`EmptyState`, `ErrorState`, `ConfirmDialog`, `StickyActionBar`, the
`Select`, the date pickers, sheets and dialogs take the new tokens and
radii. If a screen needs something a shared component nearly does, change
the shared one (the existing rule stays).

## 9. Icons

- Add `@hugeicons/core-free-icons` and its React renderer. Remove
  `lucide-react` once nothing imports it (116 files do today).
- `src/lib/icons.ts` is the single place that maps a stored icon name to a
  Hugeicons icon. The mock's build script (`MAP` in the scratch build) is
  a starting list, reproduced in the mock source's icon table; names the
  mock never used need a match chosen by eye. An unknown name falls back
  to a neutral glyph, as today.
- Hugeicons has no backspace glyph. The keypad's delete key uses a small
  custom SVG in the same 1.5 rounded stroke (path in the mock source).
- UI icons (arrows, close, search, plus) come from the same set so stroke
  and corners match.

## 10. Project rules

CLAUDE.md's "Tech stack", "Mobile-first UX rules" and the colour, radius,
surface, accent and navigation rules are rewritten to describe this
design, in the same commit series that makes them true.
`docs/design-system.md` gets a Phase 15 edition. Rules that are about
behaviour, not look, are kept word for word: money, RLS, server actions,
44px targets, 16px inputs, no native date or select, the keypad, required
field marks, no em dash in user-facing strings, three ways to reach every
row action.

## 11. Stages

Each stage is one branch stacked on the previous one, pushed when its
checks pass. Nothing merges to `main` until the last stage is approved.

1. Foundation: tokens (CSS and `tokens.ts`, with the contrast test),
   Manrope, radii, Hugeicons and the icon map, the logo assets. The app
   runs and looks transitional.
2. Shell: floating tab bar, sidebar, `PageHeader`, sheets, dialogs, toast.
3. Shared components: everything in `components/shared` and
   `components/ui`.
4. Home: the route, the ribbon, signed-in landing, tab order and labels.
5. Activity and Add record.
6. Insights and Budgets.
7. Accounts, More, Recurring, Goals, Investments, Lent, Categories,
   Payees, Settings, Import, Export, About, Share.
8. Auth, onboarding, marketing, 404, manifest, OG image, splash.
9. Rules and proof: CLAUDE.md, `docs/design-system.md`, remove
   `lucide-react` and dead Phase 14 CSS, full test pass, a screenshot of
   every route at 360px in both themes saved under `docs/screenshots`.

## 12. How it is proven

- `pnpm typecheck`, `pnpm lint`, `pnpm test` and `pnpm test:e2e` pass at
  the end of every stage (Node 22).
- `tokens.test.ts` covers every text and surface pair in section 6.
- `grep -rn "#" src/components` still finds nothing.
- The a11y e2e spec passes on every route in both themes.
- A new e2e check asserts no horizontal scroll and no tap target under
  44px on every route at 360px, and that Add record fits 360 by 640.
- Not provable in CI and stated as such when handing over: a screen
  reader pass and a real-phone pass. The owner or a tester does those.

## 13. Settled after the builder check [all my calls]

1. **Insights keeps every feature Analysis has**: Week, Month, Year and
   Range, the income/expense toggle, the account filter, tag totals, the
   balance line, the calendar and the recap. No "6 months" period is
   added. The donut becomes ranked bars. Charts with several series use a
   tonal violet ramp plus a direct label, never the tints.
2. **The non-goal list wins over the mock.** Hide amounts, a Tags
   management screen and week-by-week extras the app does not already have
   are not built. They are listed for the owner at hand-over.
3. **A bill is what `src/lib/budget-pace.ts` already calls one**: spending
   posted by a recurring rule. The ribbon's dashed line is (total budget
   less recurring commitments) / days in the period, and is not drawn when
   there is no budget. The ribbon follows the user's payday month, like
   every other month in the app.
4. **Tints stay dormant**: column, tokens and tests are kept; nothing
   paints them. Deleting them later is easy, restoring them is not.
5. **"Settings" keeps its name.** More uses the mock's grouping, all URLs
   stay, Export keeps its own row, Goals sits under Plan.

## 14. Left to the builder

- File and component names for new pieces (Home, ribbon, Payees).
- Whether pills, the figure sentence and the ribbon are new components or
  variants of existing ones.
- The Hugeicons match for each stored name the mock did not cover.
- Motion details within "150 to 300ms, reduced motion respected".
- Where quick entry, payee and tags, and the worth-it toggle sit in the
  new Add record.
- The exact order of work inside a stage.
