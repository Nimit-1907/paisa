# Violet redesign implementation plan

> **For agentic workers:** use superpowers:executing-plans. The owner asked
> for the whole build without stops, so it runs natively in one session.

**Goal:** the app wears the look approved in the mock the spec links to,
with a new Home, in both themes, losing no feature.

**Architecture:** tokens, font and icons change first, then the shell and
shared components, so most screens follow without being edited; screens are
then finished in groups. One branch per stage, stacked on `feat/weekly-recap`.

**Tech stack:** unchanged, except Hugeicons replaces lucide-react.

**Spec:** `docs/superpowers/specs/2026-12-29-violet-redesign-design.md`

## Global constraints

- No database change. Money stays minor units through `<Amount>`.
- No hex in `src/components`. AA for all text in both themes.
- Tap targets 44px, inputs 16px, no sideways scroll at 360px.
- No em dash in user-facing strings. No native date or select.
- URLs stay. Labels: Records is Activity, Analysis is Insights.
- After each stage: typecheck, lint, unit tests, build; e2e at 5, 7 and 9.

## Review focus

- No accounts, no budget, no records: Home still reads correctly.
- A past month on Home: the balance is today's and must say so.
- A stored icon name we no longer map: neutral glyph, no crash.
- Long names and nine-digit amounts at 360px: no overflow.
- Reduced motion and dark theme on every new piece.

## Tasks

- [ ] **1 Foundation** (`feat/redesign-foundation`): `globals.css`,
  `lib/tokens.ts` + test (new pairs: on-accent/accent, text/accentSoft,
  accent/background, accent/accentSoft, warning), `lib/fonts.ts` (Manrope),
  `components/icons.tsx` (Hugeicons wrapped as components with the names the
  app already imports), `lib/icons.ts` on top of it, codemod imports.
- [ ] **2 Shell** (`feat/redesign-shell`): `dock.tsx`, `sidebar-nav.tsx`,
  `lib/nav.ts`, `page-header.tsx`, `header-chrome.tsx`, `BrandMark`, dialog,
  drawer, sonner.
- [ ] **3 Shared** (`feat/redesign-shared`): surface, hero-stat,
  segmented-control, list-row, tile, pill, progress-bar, field-card, button,
  tile/icon pickers, calendar, tint picker out of the forms.
- [ ] **4 Home** (`feat/home`): `lib/month-ribbon.ts` + test, `/home` route,
  `components/home/*`, signed-in landing, e2e.
- [ ] **5 Activity and Add record** (`feat/redesign-activity`).
- [ ] **6 Insights and Budgets** (`feat/redesign-insights`).
- [ ] **7 Everything under More** (`feat/redesign-more`), Payees.
- [ ] **8 Auth, onboarding, marketing, 404, brand assets**
  (`feat/redesign-public`).
- [ ] **9 Rules and proof** (`feat/redesign-proof`): CLAUDE.md,
  `docs/design-system.md`, drop lucide-react, dead CSS, layout e2e,
  screenshots of every route.
