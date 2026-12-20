---
name: ui-audit
description: >-
  Run a fast, diff-scoped Pickleball Matchmaker UI consistency & deduplication audit
  on modified components and pages. Checks hardcoded hex colors, DESIGN.md tokens,
  contrast floor, static-container dropshadows, copy-pasted JSX blocks, and
  reinvented primitives from src/components/ui/. Complements the `impeccable` skill.
---

# Pickleball Matchmaker UI Diff Audit

Use this skill after editing UI files under `src/components/` or `src/app/` to catch hardcoded tokens, duplicated code, and reinvented shared primitives before committing.

> **How this pairs with `impeccable`:**
> - **`ui-audit` (this skill)** is the fast, repo-specific guardrail for every UI diff: mechanical checks (`npm run audit:ui`) + checking the diff against `DESIGN.md` and `src/components/ui/` to prevent drift and duplication.
> - **`impeccable`** handles deeper UX critique, visual polish, accessibility/performance/responsive audits, and rendered browser checks (`audit`, `critique`, `polish`, `harden`). Escalate to `impeccable` whenever you ship a new screen, major layout change, or need visual verification in a browser.

## Step 1: Run the deterministic audit

Run the diff-scoped audit script:

```bash
npm run audit:ui
```

This checks all git-changed UI files (or pass explicit paths: `node scripts/ui-audit.mjs path/to/file.tsx`) for:
1. **`hardcoded-hex`** — Raw hex colors outside `src/app/globals.css` (maps known hex values to semantic tokens in `DESIGN.md`).
2. **`low-contrast-neutral`** — `text-neutral-400` / `text-neutral-300` on light surfaces (violates the 4.5:1 contrast floor).
3. **`static-container-shadow`** — Neobrutalist offset dropshadows on static `<div>`, `<section>`, `<header>`, `<article>`, `<aside>`, or `<main>` containers.
4. **`duplicate-block`** — 10+ line normalized JSX/code blocks duplicated elsewhere in `src/components/` or `src/app/`.

Fix every genuine finding. Only add `// ui-audit-ignore-next-line: <reason>` for documented, intentional exceptions (such as QR canvas output or print-specific SVG colors).

## Step 2: Semantic deduplication & design-system review (fresh context)

Mechanical checks cannot catch *semantic* duplication (e.g., hand-rolling a modal, close button, segmented switcher, or dropdown with slightly different markup).

For non-trivial UI diffs (new components, 30+ changed lines, or new views), delegate a quick read-only `research` subagent with:
- The output of `git diff -- src/components src/app`
- `DESIGN.md` (including the `src/components/ui/` Component Inventory)

Ask the subagent to report **only** concrete findings across these five checks:
1. **Reinvented primitives:** Does the diff hand-roll anything already provided by `src/components/ui/` (`Button`, `buttonVariants`, `BackButton`, `CloseButton`, `Modal`, `BottomSheet`, `ConfirmDialog`, `SegmentedTabs`, `CustomDropdown`, `Alert`, `Badge`, `EmptyState`, `FormField`, `Input`, `Label`, `OtpInput`, `RatingSlider`, `Skeleton`, `Toast`, `VisibilityToggle`, `IntentPrefetchLink`, `ClientDate`/`ClientTime`, `icons.tsx`)?
2. **Repeated local patterns:** Is the same card/row/pill/header pattern repeated across files in the diff where a shared component or helper should be extracted?
3. **Token & surface hierarchy:** Are top-level cards/modals cream (`bg-surface`) and interactive controls/inset boxes white (`bg-white`)? Are raw hexes avoided in favor of semantic utilities?
4. **Action discipline (`AGENTS.md` §3):** At most one `primary` CTA per view, single entry point per action, no redundant eyebrow pills/badges above clear titles, no dropshadows on static containers.
5. **Escalation check:** If this diff introduces a new page, major layout restructure, or complex responsive/interactive flow, recommend running the `impeccable` skill (`audit` or `critique`) before shipping.

## Step 3: Re-verify

After applying fixes, re-run:

```bash
npm run audit:ui && npm run typecheck && npm run lint
```
