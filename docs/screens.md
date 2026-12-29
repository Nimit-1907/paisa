# Screens

> Written for Phase 13. The purposes and decisions below still hold; the look
> is Phase 15, in `docs/design-system.md`. Records is now called Activity,
> Analysis is Insights, and Home is new.

Phase 13: the modern UI/UX pass, screen by screen. One section each —
what the screen is for, what was decided and why, which states it covers, and
what the screenshots show.

Phases 10–12 set the rules this applies: purpose first, AA contrast in both
themes, one focal point per screen, reduced motion respected, mobile-first at
360px, quiet purposeful motion, the bar motif, Inter + Instrument Serif,
colour only from tokens. Those still hold; where Phase 13 changes one, the
change is logged here and in CLAUDE.md.

Screenshots are at `docs/screenshots/<screen>-<width>-<theme>.png`, four per
screen, regenerated with `node scripts/shots.mjs [screen…]`. That directory
is gitignored — the repo carries no binaries, and the pictures that _gate_ the
build are the Playwright baselines in `e2e/visual.spec.ts`.

---

## Glossary

The words this app uses, and the ones it does not. Every label, button,
toast, empty state and heading uses the left-hand column. Sentence case
everywhere, second person, no jargon.

| Word                     | Means                                             | Never                                      |
| ------------------------ | ------------------------------------------------- | ------------------------------------------ |
| **Record**               | One expense, income or transfer.                  | transaction, entry, item, log              |
| **Account**              | Where money sits: cash, a bank, a card, a wallet. | wallet (as a general term), source         |
| **Category**             | What a record was for.                            | tag, label                                 |
| **Budget**               | A monthly limit on one category.                  | goal, cap, target                          |
| **Recurring**            | A rule that creates records on a schedule.        | repeat (as a noun), subscription, schedule |
| **Transfer**             | Money moved between two of your own accounts.     | internal transaction, move (as a noun)     |
| **Expense** / **Income** | Money out / money in.                             | debit, credit, spend (as a noun)           |
| **Month**                | The month on screen, which the header switches.   | period, cycle                              |

Phrases that recur, fixed so they read the same everywhere:

- **"Left to spend"** — a budget's remaining amount. Not "remaining",
  not "available".
- **"Over by ₹400"** — past a budget. Not "exceeded", not "-₹400".
- **"Not enough data yet"** — an insight that cannot be computed honestly
  from a few days. Not "N/A", not a zero.
- Verbs name the object: **"Save expense"**, **"Move ₹2,000 to HDFC"**,
  **"Set budget"** — never a bare "Save", "Submit" or "OK".

---

## The states matrix

Every screen below answers all six. Where a state cannot occur, the section
says so and why, rather than leaving a gap.

| State            | What it looks like                                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| **Loading**      | A skeleton in the shape of what arrives — `RowSkeleton`, `HeroSkeleton`, `CardSkeleton`. Never a spinner where a layout is known. |
| **Empty**        | Illustration or icon, one sentence, one button. `EmptyState`.                                                                     |
| **Error**        | What happened in our words, and a retry. `ErrorState`. Never a database message.                                                  |
| **Success**      | The Phase 11 ending: haptic, one toast that names what happened, Undo where undoing is safe.                                      |
| **Partial data** | "Not enough data yet" rather than a number computed from three days.                                                              |

---

## 6. Landing (`/`)

**Purpose.** One decision: start. Everything on the page either supports that
decision or gets out of its way.

**Layout decisions**

- Hero is the headline in Instrument Serif, one supporting sentence, one
  primary button — **"Get started free"** — and **"See how it works"** as a
  text link beside it. A text link rather than a second button: two buttons of
  equal weight present two decisions where there is one.
- The star element is the drawn `AppPreview`, beside the headline from `lg`
  up and below it on a phone.
- Three feature blocks (Track, Budget, Recurring), each carrying a crop of the
  screen it describes. The crops are **drawn from the app's own tokens**, not
  captured as images. A PNG would be heavy, soft at 3x unless heavier still,
  stale the moment a colour token changes, and — on the page whose whole job
  is painting fast — three more render-blocking requests on a page that is
  already missing its LCP target by 250ms.
- Privacy section, then an FAQ, then a final CTA, then the footer with
  Features, FAQ and Privacy.
- **The FAQ is `<details>`, not a component.** It is an accordion in the way
  that matters — one question a row, opens and closes, works from the
  keyboard — and it costs the page nothing to hydrate. The full FAQ at `/faq`
  leaves every answer open instead, because that is the page search engines
  read for rich results and a collapsed answer does not qualify for them.
- **The sticky header earns its background by scrolling**, driven by a CSS
  scroll timeline rather than a scroll listener. This keeps the marketing
  pages what they have been since Phase 10: server-rendered markup with
  nothing to hydrate. The keyframe has only a `from`, so the implicit `to` is
  the header's own glass — every way it can fail (no scroll-timeline support,
  a reduced-motion rule collapsing the duration) fails to a header that is
  simply always frosted. Measured: transparent at the top, glass past 72px,
  and glass under `prefers-reduced-motion: reduce`.

**States.** Loading, error and offline do not apply — it is a static server
-rendered page with no data to fetch and no writes. Empty cannot occur. The
only dynamic state is the header's scroll position.

**Screenshots.** `landing-360-light`, `landing-360-dark`, `landing-1280-light`,
`landing-1280-dark`. No horizontal scroll at 360 (measured: 0px).

---

## 7. Auth (`/login`, `/signup`, `/forgot-password`, `/reset-password`)

**Purpose.** Get one person through one gate, with nothing else on screen.

**Layout decisions**

- One centred card on a phone. From `lg` it **splits**: the app preview on
  the left, the form on the right. A form 384px wide floating in the middle of
  a 1,280px window reads as an error page, and the left half is the only place
  a signed-out visitor sees what they are signing in to.
- The grain sits over the whole frame rather than over the card, because these
  screens are mostly empty surface and that is what the texture is for. It is
  the same `Grain` the month card uses — moved to `components/shared/` now
  that two places want it.
- **"Forgot password?" moved up beside the Password label.** Under the field
  it sat between the password and the submit button, so the thing you tab to
  after typing your password was the way out of the form. `FormRow` grew an
  `action` slot for this.
- **The last email used is filled in.** Per-device, in `localStorage`, wrapped
  in try/catch — a private window makes those accessors throw, and a sign-in
  page that crashes because it could not remember an address is worse than one
  that does not remember. Set in an effect rather than as a default value, or
  the first client render would not match the server's. Focus then goes to the
  password, which is the field that person was going to fill in anyway. Only
  the address: the password belongs to the browser's password manager, which
  the `autoComplete` attributes already hand it to.

**The password checklist (signup)**

A checklist, not a bar. A bar answers "how good is this?" with a number
nobody can act on, and the usual implementations rate `P@ssw0rd!` well and
`correct horse battery staple` badly.

The honest difficulty: the schema enforces **one** rule — eight characters.
A checklist of four rules that look mandatory and are not teaches people that
this app's messages can be ignored. So it shows one **required** line and
three **"Stronger if it also:"** lines, visually and textually separated.

`passwordAdvice()` is tested against `signUpSchema` directly, so the
checklist and the gate cannot disagree and say "done" to something the submit
will bounce. Length is counted in code points, so eight emoji are eight
characters to the person typing them. Measured in the browser:

| typed               | required | 12+                          | number/symbol | not common  |
| ------------------- | -------- | ---------------------------- | ------------- | ----------- |
| _(nothing)_         | not yet  | _hidden until typing starts_ |               |             |
| `pass`              | not yet  | not yet                      | not yet       | done        |
| `password`          | **done** | not yet                      | not yet       | **not yet** |
| `kitchen table 99!` | done     | done                         | done          | done        |

**Check your email**

- Names the address it sent to. "Check your email" is useless if you have
  three, and this is the last moment a typo is catchable — seeing `nimt@…` on
  screen turns a dead end into a correction.
- **Resend after 30 seconds**, with the countdown shown. Offering it
  immediately mostly spends someone's rate limit on a second copy of an email
  already in flight. Measured: disabled on arrival, "You can ask for another
  in 30 seconds."
- The timer keeps ticking past the threshold rather than clearing itself —
  clearing it meant a second send, which resets the count, had nothing left to
  tick it back up, and the button stayed disabled for as long as the screen
  was open. Found and fixed before it shipped.
- `resendConfirmation` answers the same way whatever happens, like
  `requestPasswordReset` already did: a different answer for "no such account"
  would let an anonymous caller test addresses one at a time. Rate limiting is
  the one failure worth saying out loud, because waiting is something a person
  can actually do.

**States.** Loading is the submit button's own spinner — there is no data to
fetch, so no skeleton. Empty does not apply. Error is inline on the field plus
a toast, in our words, never the auth server's. Offline: the submit fails and
the toast says to check the connection. Success for sign-in is the app;
for signup and reset it is the Check-your-email panel. Partial data does not
apply.

**Screenshots.** `login-*`, `signup-*`, `forgot-*` at both widths and themes,
plus `signup-360-checklist` and `forgot-360-sent` for the two states a static
visit cannot show.

---

## 8. Onboarding (`/onboarding`)

**Purpose.** Three questions, then the first expense. Nothing is asked twice,
and nothing is asked that Settings could not change later.

**Layout decisions**

- Three steps — **You → Currency → Account** — with a thin progress bar, step
  labels, and Back from step two onward. A fourth screen ends it.
- The currency list already had the five the spec asks for at the top
  (₹, $, €, £, AED) and a search over code, name and symbol. Rows are 56px.
- **Continue moved into a sticky bottom bar** (`StickyActionBar`, the one the
  sheets use). That needed the page to change shape: it was a vertically
  centred block, and a bar can only stick to the bottom of something that
  reaches the bottom. The page is now a full-height column with the step
  centred in the space left over. Measured at 390×844: the bar's bottom edge
  is at 844.
- **Auto-focus, with one exception.** Step one focuses the name — the only
  field on screen. Step three focuses the opening balance, since the account
  name above it is already filled in. **Step two does not**: it is a list to
  pick from with a sensible answer already selected, and opening the keyboard
  would cover the list in order to offer a search nobody asked for.
- Errors are scoped to the field that caused them. They had all been rendered
  under the opening balance, which is the wrong place for a message about the
  second account's name. Scoping them introduced a second problem, which
  review caught: everything is submitted from the last step, so a complaint
  about the name or the currency pointed at a field two steps back and was
  therefore shown nowhere. A field→step map sends the user to the step that
  owns it. Measured: a 120-character name submitted from step three lands back
  on step one with "That name is a bit long." under the field.

**The second account**

The spec asks for an "Add bank account" option. It is a disclosure on step
three rather than a fourth step — most people finish with one account, and a
step that exists to be skipped makes setup feel longer than it is. Opening it
focuses the name field, since the panel appeared in answer to a tap.

Two things review caught here, both real, both about writes that have to
survive being run twice:

1. **The insert was not idempotent**, while the Cash account beside it already
   had the update-or-insert shape. Setup is not finished until the profile
   write lands, so anything failing after the account write leaves the user on
   this screen to try again — and a plain insert hands them a second HDFC each
   time. It is matched on name now.
2. **Naming the second account "Cash"** would have found the _first_ account
   and overwritten its opening balance with the bank's, finishing setup with
   the balance lost and no second account made. The rule lives in
   `onboardingSchema` as a cross-field refine, so the form and the action
   cannot disagree about it, with the lookup excluding the first account's id
   as a second line of defence.

Verified against the database rather than assumed:

| run   | what was done                                       | accounts afterwards                                                                    |
| ----- | --------------------------------------------------- | -------------------------------------------------------------------------------------- |
| first | setup with HDFC at ₹25,000                          | `Cash/cash/0/sort 0`, `HDFC/bank/2500000/sort 1`                                       |
| retry | `display_name` set back to null, same name, ₹31,000 | still two; HDFC now `3100000` — corrected, not duplicated                              |
| clash | second account named "Cash"                         | refused, "Give the second account a different name." under `bankName`, nothing written |

**States.** Loading is the Start-tracking button's own spinner. Empty does not
apply — every step has a default. Error is inline under the field that caused
it plus a toast, and a dropped connection is caught explicitly so the button
cannot sit on "Setting up…" for ever. Offline: the save fails and says so.
Success is the welcome screen, whose one button is "Add your first expense"
and which goes through `startTracking()` so the shell is rebuilt and the
navigation happens in one step. Partial data does not apply.

**Screenshots.** `onboarding-360-step1/2/3`, `onboarding-360-done`,
`onboarding-360-nameclash`, `signup-360-sent`.

---

## 12. Search and filters

**Purpose.** Stop reading the month, find one thing.

**Search is a mode, not a field.** It takes the whole screen on a phone and
becomes a dialog from `lg`. A box tucked inside the filters sheet made
searching a three-tap detour, and the keyboard covered the results anyway.
It lives at `?search=1`, like `?add=1` does, so a refresh keeps it open and
the back button closes it.

Under the input are the only two things worth offering:

- **Recent searches**, which on a phone is most searches. Five, newest first,
  matched case-insensitively so "Swiggy" after "swiggy" moves the one entry up
  instead of making a second. Stored per device in `localStorage` with every
  accessor wrapped — a private window makes them throw — and **shaped on the
  way out**, because what is in storage was written by an older version of the
  app, another tab, or by hand in devtools. Twelve tests cover that shaping
  and the blocked-storage path.
- **One-tap filters**: this month, over ₹1,000, income only, then the six
  categories most used, each with the same coloured dot the rows carry.
  A list of forty category names is a wall of text; the colour is how people
  find the one they want.

**Nothing is searched as you type.** A query per keystroke over a month of
records is a lot of work to render a list nobody is reading yet, and the
keyboard's own Search key is the gesture people already have. The input is
`type="search"` with `enterKeyHint="search"` so that key says so.

**Active filters are chips you can take off.** A filter you cannot see is a
filter you forget, and "where did my records go?" is the support question that
follows. The count on the Filter button says _how many_; the chips say
_which_. Each reads as a sentence fragment — "Food", "over ₹1,000",
"from 1 Nov" — because a bare value with no preposition is a guessing game
about which field it belongs to. Removing one knows the difference between a
single-valued parameter and a list: taking one category off leaves the others
alone.

An id with no category behind it — a hand-edited URL, or something deleted in
another tab — still gets a chip, labelled generically, so it can be taken off
rather than being invisible and permanent.

**The filters sheet** gained date-range presets (last 7 days, last 30 days,
first half, second half) and coloured category chips. The presets are built
from today each time they render, not once at module load: a tab left open
overnight would otherwise offer yesterday's "last 7 days". A second tap on
the active preset clears it, so the chips are not a one-way door.

**Measured.** Opening focuses the input; typing "metro" and pressing Enter
gives `?q=metro`, 4 records, and a `"metro"` chip; reopening shows "metro"
under Recent; "Last 7 days" fills `2026-11-09`→`2026-11-15` and a second tap
empties both.

**States.** Loading: the list behind keeps its own skeleton. Empty: the
records empty state switches to "Nothing matches those filters" with a Clear
filters button. Error and offline are the list's. Success is the result set
itself. Partial data does not apply.

**Screenshots.** `records-390-search`, `records-390-filtered`,
`records-390-filters`.

---

## 11. Record detail

**Purpose.** Everything about one record, and every way out of it.

**The trade, stated.** Opening a row used to go straight to the edit sheet,
which is the fastest route to fixing a typo and the slowest to everything
else: duplicating, finding the rest of a category, or seeing which rule
created a record were all behind a long-press that announces itself to
nobody. This adds one tap before editing and puts every action on a record in
one visible place. The fast path survives — the row's own menu still has Edit
on it, so people who know the gesture keep it.

**Layout decisions**

- A sheet on a phone, a centred dialog from `lg`, through the same
  `ResponsiveSheet` every other sheet uses.
- The amount is the hero, in the anchor serif, coloured by kind, and
  **always exact**: a list can trim ".00", but the screen you opened to check
  an amount cannot. `paise="show"` overrides the preference here.
- Then the facts, as a `<dl>`: category with its dot, account (or
  "Cash → HDFC" for a transfer), the full date and time, the note, and
  "See the rule" when a recurring rule made it.
- Duplicate and Show similar side by side; Delete as a quiet text button;
  Edit as the one primary action in the sticky footer. Duplicate takes the
  full width on its own when there is no category to be similar to — a
  disabled button explaining why the other one is missing is noise where a
  gap would do.
- **Deliberately not a form.** Everything here is a fact or a place to go; the
  moment it holds a value it has to worry about saving, and there is already
  a sheet that does that properly.

**Held by id, not by value.** The record behind an open sheet can change
underneath it — an edit saved from the sheet, a refresh landing, the row
deleted in another tab. Looking it up each render means the sheet shows what
is true now and closes itself when the row is gone, rather than displaying a
record that no longer exists.

**Measured.** Tapping a row opens "Transport — Metro card top-up / −₹250.00 /
Category / Account / When / Note / Repeats"; Edit swaps to the edit sheet;
Show similar lands on `?m=2026-11&category=…` with a "Transport" chip.

**States.** Loading does not apply — the record is already in the list that
opened it. Empty cannot occur. Error and offline belong to the actions it
launches. Success is the sheet closing behind an edit or a delete, with the
list's own toast and Undo. Partial data does not apply.

**Not done: the two-pane desktop layout.** The spec asks for list left,
detail right at `lg`. The app shell currently caps every signed-in screen at
768px, which is too narrow to split, and widening it is a change to how every
page sizes itself. That is in the responsive pass (Part C) rather than
smuggled in here; until then the detail is a centred dialog on desktop, which
shows the same thing.

**Screenshots.** `records-390-detail`.

---

## 10. Add / Edit record sheet

**Purpose.** Log a spend in four taps, and let the unusual case still be
possible without making the usual case slower.

Most of this screen was built in Phases 6–12: the calculator keypad, the
quick-add chips, the category grid ordered by what you use at this hour, the
account and date chips, the "More options" fold, and the save button that
names what it will do ("Save expense · ₹450"). Phase 13 added four things.

**The segmented control slides.** One pill that moves, rather than three that
fade in and out. The movement is the point: it says the three are one choice
with a position, and it carries the eye from where it was to where it now is,
so the change registers without anything flashing. The pill takes the colour
of the type it arrives at, so the sheet's accent follows the choice. Measured
at 390px: the indicator sits at 0, 113 and 226 with a width of 109, and the
background goes expense-soft → income-soft → transfer-soft.

**The note field suggests notes you have written.** Notes repeat far more than
people expect — "DMart run", "Metro card top-up" — and retyping one on a phone
keyboard is most of the effort of logging a record. `note_suggestions()`
returns the last year's notes, most-used first and then most-recent,
deduplicated case-insensitively while keeping the spelling of the most recent
(somebody who switched from "swiggy" to "Swiggy" meant the second). It is a
**native `<datalist>`**, not a combobox of our own: nothing to hydrate,
keyboard-operable everywhere, and — unlike a popup we positioned — it cannot
cover the Save button on a short screen. The limit is clamped server-side, so
a client asking for a million rows gets fifty.

**Dismissing a sheet with something in it asks first.** A sheet is closed by
swiping it down or tapping the backdrop, both easy to do by accident on a
phone and neither of which looks like "throw this away".

The detail that matters: **"changed" is a comparison, not a flag**. A `dirty`
flag set on the first keystroke stays set after the value is typed back to
what it was, and then asks somebody to confirm discarding nothing. The sheet
snapshots every typeable field when it opens and compares. Measured: opening
and closing asks nothing; typing a 5 and closing asks; pressing backspace
first and then closing asks nothing again.

**States.** Loading is the save button's own spinner. Empty does not apply.
Error is inline on the field, which opens "More options" when the field is
folded away — a collapsed section with the error in it is a form that refuses
to save and will not say why. Offline: the save fails and says so. Success is
the Phase 11 ending, with Undo, or Rules where a repeat was created. Partial
data does not apply.

**Screenshots.** `sheet-390-transfer`, `sheet-390-discard`.

---

## 13. Insights (`/analysis`)

Rebuilt in the Minimal look. How it is put together is in
`docs/design-system.md`, "Insights".

**Purpose.** Answer three questions in order: how much, on what, and when.

**States.** No loading boundary: the dock prefetches the whole screen, and a
skeleton delayed every cold open for a page the server renders in ~60ms. The
balance chart mounts a moment after the screen paints (`shared/deferred.tsx`),
in a placeholder of its own height. Nothing in the period is an `EmptyState`
with Add record. Nothing on one side says so in the sentence, and the cards
about that side are left out.

**Partial data.** The average divides by the days that have happened since the
first record, and says "so far". The change is measured against as many days
of the period before, which are named beside it.

---

## 14. Budgets (`/budgets`)

**Purpose.** "How much have I got left, how much is that a day, and which
budget will not last?"

Its parts and rules are in design-system.md, section 10.

**States.** No loading boundary, for the reason Analysis gives. Empty is "No
budgets this month" with Copy last month's budgets when there are any, or Set
a budget. A limit with no budgets offers one. Error and offline belong to the
shell and the sheet. Success is a toast with Undo. A past month says how many
categories stayed under.

---

## The screens behind More

Redesigned together on 2026-12-30, on the shared parts in
`docs/design-system.md` section 11. What was decided for each:

- **Accounts.** Two cards, "Money you have" and "Cards and loans", each in
  your order, the second with what is owed in all. Reorder shows them as the
  one list the order belongs to. A row holds its name in full; its actions are
  on a hold, a right-click, and the account's own page.
- **An account.** Its records are the same rows, and open the same sheet, as
  on Home and Activity. A transfer into it is money in.
- **Recurring.** What it costs a month, then Due soon, Active, what looks like
  it repeats, and Paused. The button says "Pay", or "Got it" for money in.
- **Lent and borrowed, Groups.** People and groups are letters in a circle.
- **Investments.** New investment and New goal are in the header. Holdings
  has a heading only for a kind held more than once.
- **Goals.** The bar is violet up to the target and green at it: nearly full
  is good news, where for a budget it is a warning.
- **Settings.** Name, Money and dates, Preferences, Appearance, Security.

What follows is older; where it disagrees, the list above is right.

## 15. Accounts (`/accounts`)

**Purpose.** What you have, and where it is.

- **Two figures, one at a time.** "Total balance" is the spendable money — the
  accounts ticked into the total. "Net worth" is every account, including the
  ones left out, which is usually a savings pot somebody deliberately did not
  want counted against this month. Showing both at once invites the question
  of which is the real one; the toggle makes it a choice and the caption says
  which is on screen. The toggle is **hidden when nothing is excluded**, since
  the two numbers would be identical.
- **A Transfer button in the header.** Moving money between your own accounts
  is the thing you come to this screen to do, and it was four taps away
  through the FAB and the Transfer tab. Hidden below two accounts: a transfer
  needs somewhere to go, and a button that can only fail is worse than none.
- Hero on `HeroStat`, headings on `SectionHeader`, figures through `Amount`.

**Measured** at 390px with one account excluded: "TOTAL BALANCE / ₹3,02,996 /
Across 3 of 4 accounts" toggles to "NET WORTH / ₹3,06,612 / Every account,
including the 1 left out of your total", `aria-pressed` flipping with it.

**Not done, and why:**

- **The card grid** (2 columns on tablet, 3 on desktop). The accounts list is
  drag-reorderable, and that ordering is what the bottom of every account
  picker uses. A grid would have to give that up or reimplement it in two
  dimensions, and reordering is a feature people use where a grid is a
  preference. Listed in the gaps.
- **The 30-day trend line per account.** It needs a per-account daily balance
  series, which is a query that does not exist. Listed in the gaps.

**States.** Loading is the shell's. Empty is "No accounts yet" with Add
account. Error and offline belong to the sheet. Success is its toast. Partial
data does not apply.

---

## 18. Recurring (`/recurring`)

**Purpose.** What repeats, what it costs, and what is about to happen.

- **A hero: "Scheduled this month".** Rent, a phone bill and three
  subscriptions are a number nobody holds in their head, and it is the number
  that decides whether a month is comfortable. It leads the screen for the
  same reason the month card leads Records.
  - **Expenses only.** Mixing a salary into "scheduled" gives a figure that is
    neither what goes out nor what is left, and the question being asked is
    the first one.
  - Weekly rules count four times, which is how often they are actually paid
    in most months.
- **Due soon** is the next seven days, and it comes _out_ of Active rather
  than being repeated above it. A rule in two lists is a rule somebody pauses
  twice and is surprised the second time.
- Amounts through `Amount`; headings through `SectionHeader`.

**Measured**: "SCHEDULED THIS MONTH ₹24,448 / 1 due in the next 7 days", then
"Due soon · 1" and "Active · 3". The total checks out by hand — ₹250 weekly
×4, plus ₹22,000 rent, ₹799 and ₹649.

**States.** Loading is the shell's. Empty is "No recurring records" with
"Add a repeating record". Error and offline belong to the rule sheet. Success
is its toast. Partial data does not apply.

**Not done: the rule detail timeline** — the next five dates and the history
list. The detail page exists with Pause/Resume, Skip, Edit and Delete from
Phase 6; the timeline is in the gaps.

---

## 17, 19, 21. Categories, More, Export

These three needed no structural change for Phase 13 — they were already a
tabbed tile grid, a grouped list and a form. What they got is the sweep that
went through every screen: the `text-ink-*` emphasis steps in place of
`text-muted-foreground`, the two-radius family in place of `rounded-xl` and
`rounded-2xl`, and `SectionHeader` for group headings.

The radius sweep was not a blanket replacement. `rounded-xl` is 16.8px, which
is neither of this app's two radii, so it became `rounded-card` where it sat
on a card surface and `rounded-control` everywhere else — 48 files, verified
by loading every signed-in screen at 390px and checking for overflow and page
errors.

**Not done on Categories:** drag-to-reorder already exists, but the spec's
"live preview tile at the top of the edit sheet" does not. Listed in the gaps.

---

## 22. System screens

**404 and the error boundary did not exist.** A mistyped URL fell through to
Next's default page, and a thrown route error showed the framework's own
overlay in development and a blank screen in production. Both are now part of
the app.

**404** — reached by a mistyped URL, a stale bookmark, or a link to a record
that has since been deleted, which is the common one. That is why it does not
say "the page you requested does not exist" in a tone of mild accusation:
something is gone, here is the way back. One action, the same one every
system screen offers. A 404 with a nav bar and three suggestions is a maze
with a signpost in it. Measured: a real HTTP 404, not a 200 with sad text.

**Error boundary** — two things it will not do:

- **Show `error.message`.** A Postgres or PostgREST message names tables,
  columns and constraints: frightening to read, and occasionally more about
  the schema than a stranger should learn from a crash.
- **Blame the person.** Whatever happened, they pressed a button.

Two ways out, because `reset()` only helps when the failure was transient —
if the route is broken every time, retrying forever is a trap. The digest is
shown small and last: it is the one string connecting what somebody saw to
what the server logged, and it identifies the error, not the user.

**The install prompt** was built
in Phase 9 and carries the same anatomy; the token sweep brought its surfaces
and text in line with everything else.

**Screenshots.** `system-390-404`.

---

## 20. Settings (`/settings`)

**Purpose.** Change the few things that change, and get out.

Grouped sections, the live currency preview and the theme choices were built
in Phase 7. Phase 13 added the preferences that save themselves — see the
`PreferenceToggle` notes under "Show paise in lists" below — and brought the
surfaces onto the shared tokens.

**"Show paise in lists."** The setting Part A introduced needed a home. It
sits beside haptics because they are the same kind of thing: switches you
judge by the result rather than by reading. A Save button between the switch
and the effect turns a one-second decision into a three-step errand.

Two consequences of saving instantly, both deliberate:

- **A failed save puts the switch back.** A toggle left where the server
  refused it is a screen claiming something untrue, which is worse than the
  failure itself.
- **It says "Saved".** Without that, an instant-save control is
  indistinguishable from one that does nothing, and the only way to find out
  is to leave and come back. Announced politely, so it lands after the switch
  rather than over it, and it occupies no space when absent — a reserved slot
  would shift the row on every toggle.

**Measured** end to end: the switch flips, "Saved" appears, and the records
list behind it goes from ₹2,000 to ₹2,000.00 and back.

---

## Part C — responsive and consistency

### The baselines, and why they used to drift

Two things on Records vary with what has already happened today rather than
with the design, and both change the page height by hundreds of pixels: the
**month recap** card, which shows until it is dismissed and whose dismissal is
remembered on the server, and the **recurring catch-up**, which creates any
due records on the first page load of a new day.

Whichever suite loads a page first absorbs both — so the snapshots depended on
the order the suites ran in. Generated on their own after a reset they were
one height; run after the a11y and journey suites they were another, and a
full run failed eight tests with a 248px difference that was entirely data.

`settleDemoAccount()` now dismisses the recap and absorbs the catch-up at the
start of every visual test, which makes the capture independent of what came
before it. Verified three ways: baselines generated standalone, then a full
suite run (28 passed), then a second full run with no reset in between
(28 passed).

### Breakpoints

`e2e/polish.spec.ts` loads every signed-in screen at **320, 360, 390, 430,
768, 1024, 1280 and 1536** and asserts no horizontal scroll at any of them.
320 is below anything this app targets, which is exactly why it is worth
testing — it is WCAG 1.4.10's reflow floor. 768 is tablet portrait, where the
bottom tab bar is still right, and 1024 is where the sidebar takes over, so
both sides of that line are covered.

Content widths are chosen per screen by `PageShell` rather than by the app
shell: `reading` (768px) for Records, forms, settings and detail pages;
`wide` (1200px) for the bento grids on Analysis, Budgets and Accounts.
Measured with the sidebar showing: reading screens are 768px at both 1280 and
1536; the dashboards are 1009px at 1280 and 1200px at 1536.

### The shared components

| Component                   | Replaces                                                                                        |
| --------------------------- | ----------------------------------------------------------------------------------------------- |
| `PageHeader`                | Per-screen headers; now also carries back links, the offline pill and the collapsed hero        |
| `PageShell`                 | A single width baked into the app shell                                                         |
| `HeroStat` / `HeroSplit`    | Four hand-built hero cards (Records, Budgets, Accounts, Recurring)                              |
| `SectionHeader`             | Seven hand-written uppercase `<h2>`s                                                            |
| `ListRow`                   | Row anatomy rebuilt per feature; now carries both swipes, the long-press menu and hover actions |
| `StickyActionBar`           | Three copies of the keyboard-inset glass footer                                                 |
| `EmptyState` / `ErrorState` | Ad-hoc empty blocks; error states that did not exist                                            |
| `Amount`                    | `formatMoney` called directly in list rows                                                      |
| `ColorDot` (Phase 12)       | Six hand-built coloured circles                                                                 |
| `skeletons`                 | Loading shapes written per screen                                                               |

### Microcopy

The glossary at the top of this document is the list; every label, button,
toast, empty state and heading uses it. Sentence case throughout, second
person, and a verb that names its object — "Save expense · ₹450", "Move
₹2,000 to HDFC", "Set budget" — never a bare "Save", "Submit" or "OK".

---

## What is not done

Listed here rather than quietly left out.

| Item                                                       | Why                                                                                                                                                                            |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Usability test with three first-time users** (step 25)   | I cannot put this app in front of three people on a real phone. It is still owed — and it is the only item here that would have found things nothing else in this phase could. |
| **Two-pane desktop layout on Records** (step 9)            | The detail is a centred dialog on desktop, which shows the same thing. `PageShell` now makes the split possible; the work is the list/detail state and the deep links into it. |
| **Per-category detail screen** (step 13)                   | Needs a six-month-per-category trend query that does not exist. The donut legend already links to that category's records.                                                     |
| **Budget detail screen** (step 14)                         | Day-by-day spend against an ideal pace line.                                                                                                                                   |
| **Account card grid and 30-day sparkline** (step 15)       | The grid would cost drag-to-reorder, which is a working feature; the sparkline needs a per-account daily balance series.                                                       |
| **Live preview tile in the category edit sheet** (step 17) | The icon and colour pickers show their own state already.                                                                                                                      |
| **Rule detail timeline** (step 18)                         | The next five dates and the history list. Pause, Resume, Skip, Edit and Delete all exist.                                                                                      |
| **Import** (step 21)                                       | Phase 9 built Export; Import was never built, so there is no stepper to style.                                                                                                 |

Carried forward from earlier phases and still true: the landing page's LCP is
2.75s against a 2.5s target, and the app icon does not carry the bar motif
because it is a PNG and the commit review blocks new binaries.

---

## Phase 14 — the restyle, screen by screen

Phase 14 renumbers the screens (31–70) and restyles every one of them to
"modern minimal with neo-brutalist accents". The language itself, and the
decisions it forced, are in [`docs/design-system.md`](design-system.md);
this table is only the progress.

A screen is ticked when it is built in the new language, covers its states,
and has a light and a dark baseline at 360 and 1280 in
`e2e/visual.spec.ts-snapshots`.

### Shell and Records (batch a)

| #    | Screen                                   | Done |
| ---- | ---------------------------------------- | ---- |
| 9–12 | Dock, PageHeader, MonthSwitcher, sidebar | ✅   |
| 39   | Records (`/records`)                     | ✅   |
| 40   | Add record sheet                         | ✅   |

What batch (a) changed on 39–40, against the reference:

- the sheet reads in the reference's order — type, amount, note, quick-add,
  category, account and when, keypad, save pill naming the amount
- the note, the account and the date came out from behind "More options",
  which now holds Repeat alone and disappears entirely while editing
- Account, When, From and To are `FieldCard`s over native controls
- the category grid is seven tiles and a "More", with the hour's usual
  categories sorted to the front
- the keypad and the save button are pinned below the scrolling body, and
  the type tabs and amount above it
- the toast moved above the dock, with a mint tick tile and an ink Undo pill

Three accessibility regressions from the shell commit were found by
`e2e/polish.spec.ts` and fixed here: `outline-none` on the button base was
swallowing the global focus ring on every `Button`; the header avatar and
the month trigger were 36px; and the avatar's accessible name did not
contain the initials drawn on it (WCAG 2.5.3).

### Records' own screens (batch b)

| #   | Screen            | Done |
| --- | ----------------- | ---- |
| 41  | Edit record sheet | ✅   |
| 42  | Record detail     | ✅   |
| 43  | Search            | ✅   |
| 44  | Filters sheet     | ✅   |

- **41** is the add sheet with the values in it, and Delete is confirmed now.
  The swipe and the row menu keep the toast's Undo as their net — they are
  one gesture from the list you were reading. The button at the bottom of a
  form somebody opened to _change_ a record is a different mistake, and it
  costs a sheet-worth of typing as well as the record.
- **42** is the amount as the hero, with the category's tile beside its name,
  the facts as field cards, a periwinkle "Repeats monthly" pill that links to
  the rule, and Edit / Duplicate / Delete. The frequency is new on
  `TransactionRow`; the pill used to say "See the rule" from inside a table.
- **43** answers in place instead of handing the term back to the month.
  Searching inside one month is a question with an obvious answer; the ones
  worth asking need every month at once. `searchRecords` returns up to a
  hundred matches across all time, the overlay shows the total above them and
  groups them by month, and tapping one opens it in the sheet. Recent
  searches are pills rather than rows. **Escape closes it** — it is a
  hand-rolled dialog and had never had the key bound, which on a desktop is a
  modal with no way out but the mouse.
- **44** is a segmented control for the type, the shared tile grids for
  accounts and categories, and the date presets as pills. The type stopped
  being a multi-select: with three options, ticking two is the same as
  excluding the third, and "expense and income but not transfers" is not a
  sentence anybody arrived here to say.

Two fixes that came out of this batch rather than being part of it: `Input`
carried three dead classes (a `ring-3` with no ring colour, a stray `/50`
from a split opacity modifier, and `dark:bg-foreground/5`, a tint that is not
one of the eight), and the search overlay had no Escape key.

### Analysis and Budgets (batch c)

| #   | Screen                  | Done        |
| --- | ----------------------- | ----------- |
| 45  | Analysis (`/analysis`)  | ✅          |
| 46  | Category detail         | ✖ not built |
| 47  | Custom range picker     | ✅          |
| 48  | Budgets (`/budgets`)    | ✅          |
| 49  | Budget detail           | ✖ not built |
| 50  | Set / edit budget sheet | ✅          |

Analysis was not a restyle. Three of its foundations had been quietly
broken by the Phase 14 globals rewrite and nobody had looked at the screen
since:

- every card called a `bento` class that the rewrite deleted, so the whole
  screen was a stack of charts floating on the page background with no
  card, border or radius anywhere on it;
- `CHART_COLORS` pointed at `var(--border)`, `var(--muted-foreground)` and
  `var(--muted)`, and the donut's fallback palette at `var(--chart-1..5)`.
  None of those raw properties exist any more — Phase 14 defines
  `--color-border` and friends inside `@theme inline`, which is a different
  name — and an SVG attribute given a `var()` that resolves to nothing does
  not fall back. Every gridline, axis label and tooltip cursor had stopped
  being drawn;
- the donut and the balance menu were still painting from the sixteen-colour
  hex palette, which the tint migration had already replaced everywhere else.

On top of that: one bold hero carrying the period's own total and the
insight sentence (it used to be a flat strip, with the total left to be read
off the middle of the donut), both bespoke radiogroups replaced by the
shared `SegmentedControl`, and the stat tiles and chart cards onto the
shared `Card`.

**47** is a real calendar now. A native `<input type="date">` is the right
control for one date somebody already knows; a range is a shape — "the three
weeks I was away", "since payday" — and those are chosen by looking at a
month. Five preset pills lead, because most custom ranges are one of five.
(Since replaced: every range is now `DateRangeField`, the presets and a From
and To pair of `DatePicker`s whose shared `Calendar` shades the range.)

**48** drops the budget ring. It was a second shape competing with the
figure beside it for the same fact, and the `ProgressBar` underneath says it
in the width the card already has — which is also the shape every row below
uses, so the screen reads as one idea. `budget-ring.tsx` is gone; its
`useFirstFill` hook now drives the shared bar, which had grown a second,
sloppier copy of the same idea.

Two things this batch did **not** fix, listed rather than quietly left:

- the "Day by day" chart is dominated by the salary bar. Income arrives once
  a month and spending happens daily, so on one axis at day granularity the
  salary will always be ten times the tallest expense. The brief asks for
  income-versus-expense bars and that is what is there; the totals line and
  the table underneath carry what the bars cannot.
- **46** and **49** are the two detail screens that have never existed. They
  were already listed under "What is not done" above, for the same reasons:
  46 needs a six-month-per-category trend query, 49 a day-by-day pace line.

### Accounts, Categories, Recurring (batch d)

| #   | Screen                     | Done                                                          |
| --- | -------------------------- | ------------------------------------------------------------- |
| 51  | Accounts (`/accounts`)     | ✅                                                            |
| 52  | Account detail             | ✅                                                            |
| 53  | Add / edit account sheet   | ✅                                                            |
| 54  | Transfer sheet             | ✅ (it is the add sheet on its Transfer tab, done in batch a) |
| 55  | Categories (`/categories`) | ✅                                                            |
| 56  | Add / edit category sheet  | ✅                                                            |
| 57  | Recurring (`/recurring`)   | ✅                                                            |
| 58  | Recurring rule detail      | ✅                                                            |
| 59  | Add / edit recurring sheet | ✅                                                            |

**The free colour picker is gone.** Accounts and categories choose one of the
eight tints, which `src/lib/tokens.test.ts` checks against AA on both themes
before anything else runs — a promise a hex from a form could not make. The
sixteen-colour swatch row and `ColorDot` are deleted, the icon picker
previews the chosen tint behind the chosen icon, and the category sheet's
live preview is the same `Tile` every list draws. `tintForName` replaces
`colorForName` so a new category still starts somewhere sensible, and
onboarding's two accounts are tinted rather than coloured.

**Account names stopped truncating.** `"HDFC S…"`, `"ICICI Cred…"` — a drag
handle in front of every row costs 28px of a 360px line, and that was the
28px the name needed. Handles appear in a Reorder mode now, as on
Categories, and the second line carries only what the group heading above it
does not already say.

**Recurring rows lead with the date.** Twelve rules wearing twelve category
tiles is a list you have to read in full to find the one due on the 3rd; a
column of day numbers can be scanned, and the name beside it still says
which rule it is. The row's third line went with it — "Next on Thu, 3 Dec"
beside a tile reading "3 DEC" is the same fact twice.

**58** gets the hero and a timeline: five dates in a bordered card read as
five separate facts, and on a line they read as one thing continuing, which
is what a recurring rule is. **52** gets the hero, the in/out split and its
own Edit/Archive menu, because the detail is where somebody lands from a
record or a bookmark. **55** shows what each category has cost this month
under its name — a grid of names answers "what are my categories", which is
not the question anybody opens the screen with. **59** takes the segmented
frequency and a stepper for "every N": a number input there asks for the
on-screen number pad to set a value that is almost always 1 or 2, and its
native spinners are 12px tall.

Two inline `formatWith` calls were found and removed on the way — the
account and rule detail pages were printing `₹2,94,415.00` on every row,
because they predate the rule that amounts go through `<Amount>`.

Still not done, and still for the same reason: **51**'s 30-day sparkline
needs a per-account daily balance series that does not exist.

### More and Settings (batch e)

| #   | Screen                                | Done                                       |
| --- | ------------------------------------- | ------------------------------------------ |
| 60  | More / Profile                        | ✅                                         |
| 61  | Settings                              | ✅                                         |
| 62  | Change password sheet, Delete account | ✅ (both already typed `DELETE`; restyled) |
| 63  | Export                                | ✅                                         |
| 64  | Import                                | ✖ never built                              |
| 65  | About                                 | ✅                                         |

**60** is a profile hero and four groups built from `MORE_ITEMS` rather than
beside it, so the sidebar and this screen cannot drift apart about what a
screen is called. Data has one row in it, because Import does not exist and
a group with one row is still a group while an empty promise is not.

**61** is six labelled sections where it was one long card: Profile,
Currency and format (with a live preview pill of how an amount will read),
Preferences, Appearance, Security, Delete account. The theme choice is three
tiles with a two-line sketch of the surfaces rather than three words — Light,
Dark and System ask you to imagine the result, and thirty pixels show it.
The two self-saving switches moved out of a card below the danger zone and
into Preferences beside the week start, which is the last place to put
something harmless and the first place to look for it.

**63** was a CSV card and a PDF card, each with its own dates and its own
button, which asked somebody to read both before choosing either. It is a
summary hero, a two-tile format picker, the shared `DateRangeField` with its
preset pills, and one ink pill that names the file.

Three more dead classes found in `ui/switch.tsx`, the same leftovers `Input`
had: a `ring-3` with no ring colour, a stray `/50`, and `bg-input` paired
with `dark:bg-input/80` where one `bar-muted` says it for both themes.

**61 keeps its Save button.** The brief asks for changes to save instantly.
Name, currency, week start and theme save together because changing a
currency _rescales every stored amount_ — an instant save on the keystroke
after picking one is a migration nobody asked for. The two switches that are
safe to save instantly already do.

### Public, auth, onboarding, system (batch f)

| #     | Screen                                                    | Done                                                  |
| ----- | --------------------------------------------------------- | ----------------------------------------------------- |
| 31    | Landing (`/`)                                             | ✅                                                    |
| 32    | Features, FAQ, Privacy                                    | ✅                                                    |
| 33–35 | Login, Sign up, Forgot / Reset                            | ✅                                                    |
| 36    | Email confirmation / callback                             | ✅ (a route handler plus the check-your-email notice) |
| 37    | Onboarding                                                | ✅                                                    |
| 38    | Welcome screen                                            | ✅                                                    |
| 66    | 404, error, offline                                       | ✅                                                    |
| 67–70 | Offline pill, update toast, install card, command palette | ✅                                                    |

**The sixteen-colour palette is gone from the codebase.** `src/lib/colors.ts`
and its tests are deleted; the landing preview and the feature crops draw
the app's tinted squares, so the picture on the marketing page is a picture
of the product rather than of a product that no longer exists. The `color`
column stays in the database — removing a column a deployed client still
selects is a runtime error for anyone who has not reloaded — but nothing
reads it any more.

**Four places were still painting in the pre-Phase-14 slate**, and none of
them could be found by looking at the app: the browser chrome's
`themeColor`, the PWA manifest's background, the social card, and the splash
screen. All four are rendered where no stylesheet exists, so they are the
one place a hex is the right answer — they were just the wrong hexes, which
put a blue-grey bar above a warm off-white page.

The auth screens are a card now. The form used to float on the page with
nothing around it: on a phone that reads as a page, and on a laptop, where
the same 380px sits in the middle of 1400px of empty, it reads as something
that failed to load. The password checklist ticks are mint tiles, 404 and
offline share a signpost drawing, and every marketing call to action is the
ink pill the rest of the app uses.

Three deviations, all recorded rather than quiet:

- **31** keeps the three product crops where the brief asks for a six-card
  icon bento. The crops show the product; six icons describe it. The six
  tinted cards the brief wants are on `/features`, which is where somebody
  who wants the list goes.
- **37**'s opening balance stays a text field rather than the keypad. The
  step has two balances on it when the bank account is open, and one keypad
  with one plain input beside it is worse than two inputs — and 250px of
  keypad for a number typed once pushes the Continue button off a 640px
  phone.
- **37**'s progress bar stays ink rather than periwinkle. Periwinkle on the
  muted surface measures about 1.3:1; the bar is the only thing on the
  screen that says how far along you are.

### Nothing left to come

Every screen the brief numbers, 31 to 70, has been through Phase 14. The two
it names that this app has never had — **46** (category detail), **49**
(budget detail) and **64** (Import) — are listed under "What is not done"
above, with the queries or features each would need first.
