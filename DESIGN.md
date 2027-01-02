# Relly — Design System (`DESIGN.md`)

Canonical visual tokens, component standards, and interaction rules for the Relly web app.

## 1. Visual World & Mode

- **Mode:** Operate (courtside mobile-first utility with desktop parity).
- **Aesthetic:** Crisp light-mode neobrutalism designed for outdoor readability in sunlight — warm cream surfaces, pure `#000000` ink and borders, high-visibility `#ccff00` pickleball-lime primary actions, and zero decorative blur/gradients.
- **Color scheme:** Light-only (`color-scheme: light`).

## 2. Color Tokens

Defined in `src/app/globals.css` (`@theme` and `:root`). Prefer semantic token utilities (`bg-accent`, `bg-surface`, `bg-canvas`, `text-ink`, `border-ink`) over raw hex literals.

| Token | Hex | Tailwind Utility | Usage |
| :--- | :--- | :--- | :--- |
| `--color-canvas` / `--canvas-bg` | `#f7f4ee` | `bg-canvas` | Page background with subtle dot grid |
| `--color-surface` / `--neo-cream` | `#FFFDF7` | `bg-surface` | Primary cards, modals, bottom sheets, headers |
| `--color-ink` / `--neo-black` | `#000000` | `text-ink`, `border-ink` | Primary text, borders, interactive shadows (do not mix `#111` / `#111111`) |
| `--color-accent` / `--neo-lime` | `#ccff00` | `bg-accent` | Primary CTA fill, active highlights |
| `--color-accent-hover` | `#b8eb00` | `hover:bg-accent-hover` | Primary CTA hover fill (replaces `#b8e600`, `#c8f82b`, `#c6f832`) |
| `--color-warning` / `--neo-yellow` | `#fde047` | `bg-warning` | Warnings, caution pills, attention badges |
| `--color-danger` / `--neo-coral` | `#ff6b6b` | `bg-danger` | Destructive actions, error alerts |
| `--color-danger-hover` | `#ff5252` | `hover:bg-danger-hover` | Destructive CTA hover fill |
| `--color-emerald` / `--neo-emerald` | `#10b981` | `bg-emerald` | Success / confirmed status accents |
| `--color-sky` / `--neo-sky` | `#7dd3fc` | `bg-sky` | Informational accents |

### Surface Hierarchy (Cream Cards + White Controls)
- **Top-level cards, headers, sections, modals, and sheets** use warm cream (`#FFFDF7` / `--color-surface`) with `rounded-2xl` and `border-2 border-black` (no outer dropshadow).
- **Interactive controls, popout menus, and nested inset boxes** (buttons, inputs, clickable rows/chips, segmented tab bars, `···` overflow dropdown menus, nested sub-cards) use pure white (`#FFFFFF`) so they stand out cleanly against cream cards.
- **Selection vs. Primary Action:** Active tabs and selected states use solid black (`bg-black text-white` or `bg-black text-[#ccff00]`); solid lime (`bg-[#ccff00]`) is reserved for the primary CTA on each screen.

### Contrast Floor
- Body text & placeholders: `>= 4.5:1` (`#737373` / `neutral-500` minimum on white/cream; `#525252` / `neutral-600` preferred for secondary labels and interactive icons).
- Never use `text-neutral-400` (`~2.5:1`) for interactive icons, labels, or meaningful text on light surfaces.

## 3. Typography

- **Display headings (`.font-display`):** `Barlow Condensed` Bold (`700` default in `globals.css`; weights 600–900 available), `letter-spacing: -0.02em`, `text-wrap: balance`.
- **Relly wordmark (`.relly-wordmark`):** `Bricolage Grotesque` ExtraBold (`800`), lowercase (`text-transform: lowercase`), `letter-spacing: -0.04em`.
- **UI & body (`.font-sans`):** `Plus Jakarta Sans` (weights 600–800), `text-wrap: pretty`.
- **Scores, ratings, & tabular data (`.font-mono`):** `JetBrains Mono` (weights 400–800), `font-variant-numeric: tabular-nums`.
- **Inputs:** Minimum `16px` (`max(16px, 1rem)`) to prevent iOS Safari auto-zoom.

### Relly Mascot Motion & Asset Rules
- **Source animations:** Use the `.lottie` animations in `apps/web/public/mascot-lottie/` (and extracted JSON equivalents in `apps/mobile/src/assets/mascot-lottie/`), never static-only SVGs when motion is enabled.
- **Unclipped bounds (`overflow: visible`):** Relly's limbs, paddle swings, and jumps must be allowed to extend past the nominal layout box without clipping (on web, `svg.style.overflow = "visible"` and strip `clip-path`; on React Native, pad the Lottie canvas with bleed margin inside an `overflow: "visible"` wrapper).
- **Idle blinking & tap-to-replay:** Tapping/clicking Relly replays the pose from frame `0`. Hero `wave` poses play once on mount and then loop the idle blink segment (`[45, 96]`). Default playback modes: `once` (`wave`, `peek`, `celebrate`, `hyped`), `loop` (`running`, `training`, `confused`, `tired`, `sad`), and `hover` (`short`).
- **Header corner mascot:** Always use `pose="peek"` with `hideExclamation` (strips the `"Exclamation"` Lottie layer) and `playbackMode="hover"` (rests at frame `21` above the edge and plays on hover/tap).

## 4. Borders, Radii & Shadows

### Interactive-Only Dropshadows
- **Static containers, cards, sections, headers, modals, and status badges MUST NOT have offset dropshadows.** Rely on crisp black borders (`border-2 border-black` or `border-[3px] border-black`).
- **Offset dropshadows are reserved exclusively for clickable/interactive elements** (buttons, clickable cards, active controls):
  - Standard interactive controls (`sm` / compact pills / back buttons): `shadow-[2px_2px_0px_0px_#000]`
  - Primary / medium / large buttons: `shadow-[3px_3px_0px_0px_#000]` or `shadow-[4px_4px_0px_0px_#000]`
  - Active/pressed state: `active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000]`
  - Disabled state: `disabled:shadow-none disabled:transform-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400`

### Radius Scale
- **Controls & buttons:** `rounded-xl` (`12px`)
- **Cards, modals, sheets:** `rounded-2xl` (`16px`) or `rounded-3xl` (`24px` for top-level sheets/auth cards)
- **Pills, badges, avatars:** `rounded-full`

## 5. Core Component Standards

### Buttons (`src/components/ui/button.tsx`)
Use `<Button>` for `<button>` actions and `buttonVariants()` for `<Link>` / `<IntentPrefetchLink>` styled as buttons.
- **Variants:** `primary` (lime), `secondary` (white), `dark` (black bg + white text), `danger` (coral), `outline`, `ghost`, `icon`.
- **Sizes:** `sm` (`min-h-[36px]`), `md` (`min-h-[44px]`), `lg` (`min-h-[52px]`), `icon` (`h-11 w-11` / `44x44px`).
- **Rule:** At most one `primary` CTA per view; demote secondary actions to `secondary`, `ghost`, or an overflow (`...`) menu.

### Back Navigation (`src/components/ui/back-button.tsx`)
All route-level back navigation uses `<BackButton>` from `@/components/ui/back-button` in one single style across the entire app:
- **Chevron + short label pill:** White bordered pill (`min-h-11`, `rounded-xl`, `border-2 border-black`, `shadow-[2px_2px_0px_0px_#000]`) with `<ChevronLeftIcon />` and a concise destination label (e.g. `Group`, `Groups`, `Profile`, `Training`, `Back`).
- Passing `className` always appends to base styles rather than replacing them.

### Mobile Contextual Scroll Header (`src/components/ui/mobile-scroll-header.tsx`)
Mobile routes (`md:hidden`) have no static top navigation bar so screens open full-bleed; instead, `<MobileScrollHeader>` wraps the page's inline header/hero and reveals a slim `48px` (`h-12` + `env(safe-area-inset-top)`) cream bar (`bg-surface border-b-2 border-ink`, no outer dropshadow) once the inline header scrolls out of view:
- Shows screen-specific context (Relly mascot + wordmark on Home, group name + live pill on Group Dashboard, round/game status on Sessions, mini avatar + name + lime DUPR pill on Profiles, jump-to-search icon on directory pages, and compact Back + title on deep sub-pages).
- Tapping the title smoothly scrolls back to the top; the fixed bar stays unmounted until scrolled past on mobile (`< 768px`) so hidden controls never duplicate inline text or accessibility labels.
- On tabbed pages (`GroupTabs`, `ProfileTabs`), mobile pill tabs stick cleanly underneath the `48px` contextual bar (`top-[calc(3rem+env(safe-area-inset-top,0px))]`).

### Segmented & Pill Tabs (`src/components/ui/segmented-tabs.tsx`)
Use `<SegmentedTabs>` for all tab bars and compact view switchers:
- **`variant="segmented"` (default):** Lime-accented 2-way / compact view switchers (Training Hub, Stats Dashboard timeframe, Create Poll Invite mode, Drill Attempt drawer, Link Guest, Open Play format switcher). Supports `md`, `sm`, and `xs` sizes inside a white `border-2 border-black` container with active `bg-accent text-black`.
- **`variant="pill"`:** Page-level section tabs (Group Dashboard, Player Profile). Renders horizontally scrollable `rounded-full` pills on mobile (`bg-black text-white` active, white with neutral border inactive) and transitions to a full-width `border-[3px] border-black bg-white rounded-2xl` segmented bar on desktop (`lg:`).

### Overlays (`Modal`, `BottomSheet`, & `CloseButton`)
- Both trap keyboard focus while open, close on `Escape`, and restore focus to the trigger element on close.
- All modal, dialog, and bottom sheet close buttons use `<CloseButton>` (`src/components/ui/close-button.tsx`): `44×44px` (`h-11 w-11`) circular (`rounded-full`) white button with `border-2 border-black`, `shadow-[2px_2px_0px_0px_#000]`, and `<XIcon className="h-4 w-4" />`.
- Dialog and sheet containers carry no outer dropshadow.

## 6. Component Inventory (`src/components/ui/`)

Before creating a new UI element, check this inventory and reuse the existing primitive instead of duplicating markup or styles. Most primitives are re-exported from `@/components/ui`.

| Component / Hook | File | Use For |
| :--- | :--- | :--- |
| `Button`, `buttonVariants` | `src/components/ui/button.tsx` | All `<button>` actions and link-styled buttons (`primary`, `secondary`, `dark`, `danger`, `outline`, `ghost`, `icon`) |
| `BackButton` | `src/components/ui/back-button.tsx` | Route-level back navigation pill (`ChevronLeftIcon` + short destination label) |
| `MobileScrollHeader`, `MobileScrollStatusPill` | `src/components/ui/mobile-scroll-header.tsx` | Mobile-only (`md:hidden`) scroll-triggered contextual header bar with tap-to-top, compact Back, search jump, and status pills |
| `CloseButton` | `src/components/ui/close-button.tsx` | `44×44px` circular close button for modals, dialogs, and bottom sheets |
| `Modal`, `ModalHeader`, `ModalFooter` | `src/components/ui/modal.tsx` | Centered desktop/mobile dialogs with focus trap, `Escape` close, and focus restore |
| `BottomSheet` | `src/components/ui/bottom-sheet.tsx` | Mobile-friendly draggable bottom sheet overlay with focus trap |
| `ConfirmDialog` | `src/components/ui/confirm-dialog.tsx` | Confirmation prompts for destructive or important actions |
| `SegmentedTabs` | `src/components/ui/segmented-tabs.tsx` | Shared tablist primitive: lime-accented compact switchers (`variant="segmented"`, `md`/`sm`/`xs`) and responsive page-level pill tabs (`variant="pill"`) |
| `CustomDropdown` | `src/components/ui/custom-dropdown.tsx` | Styled accessible select/dropdown menus |
| `Alert` | `src/components/ui/alert.tsx` | Inline status, warning, and error banners |
| `Badge` | `src/components/ui/badge.tsx` | Compact status or metadata pills (only when meaningfully informative) |
| `Toast` | `src/components/ui/toast.tsx` | Transient feedback notifications |
| `EmptyState` | `src/components/ui/empty-state.tsx` | Empty list / zero-state placeholders with optional CTA |
| `FormField`, `Input`, `Label` | `src/components/ui/form-field.tsx`, `input.tsx`, `label.tsx` | Consistent form controls, labels, helper/error text (`>= 16px` font size) |
| `SearchBar` | `src/components/ui/search-bar.tsx` | Reusable search inputs (`sm` without icon, `md` and `lg` with leading `SearchIcon`, optional clear/loading states) |
| `OtpInput`, `isCompleteOtp` | `src/components/ui/otp-input.tsx` | 6-digit verification / code entry inputs |
| `RatingSlider`, `RATING_TICKS` | `src/components/ui/rating-slider.tsx` | Skill rating selection slider |
| `VisibilityToggle` | `src/components/ui/visibility-toggle.tsx` | Group/item visibility switcher |
| `ActivityCalendar`, `ActivityViewTabs` | `src/components/ui/activity-calendar.tsx` | Activity heatmaps and calendar view switchers |
| `DividedList`, `DividedListRow` | `src/components/ui/divided-list.tsx` | Flat hairline-divided 1- or 2-column lists (`border-t-2 border-neutral-100`) used in Past Sessions (Profile & Group), Recent Results, Stats, and Matchups cards |
| `ShowMoreToggle` | `src/components/ui/show-more-toggle.tsx` | Configurable expand/collapse toggle (`variant="pill" \| "block" \| "solid"`, optional `showChevron`) for capped lists (Group Roster, Recent Results, Past Sessions, Add Player Sheet, Open Play chips) |
| `Skeleton`, `SkeletonCard`, `SkeletonPage`, `ProfilePageSkeleton`, `FormPageSkeleton` | `src/components/ui/skeleton.tsx` | Loading placeholders |
| `ClientDate`, `ClientTime` | `src/components/ui/client-date-time.tsx` | Hydration-safe localized date and time formatting |
| `IntentPrefetchLink` | `src/components/ui/intent-prefetch-link.tsx` | Next.js `<Link>` with hover/touch intent prefetching |
| Icons (`*Icon`) | `src/components/ui/icons.tsx` | Shared SVG icon library — add new icons here rather than inlining duplicate SVGs |
| `useDialogFocusTrap` | `src/components/ui/use-dialog-focus-trap.ts` | Focus trapping and restoration for custom dialogs |
| `useTooltipPosition`, `calculateTooltipPosition` | `src/components/ui/use-tooltip-position.ts` | Viewport-safe floating tooltip positioning |
| `useTimedToast` | `src/components/ui/use-timed-toast.ts` | Message state for a `Toast` that hides itself after a few seconds |

## 7. Touch Targets & Motion

- **Touch targets:** Minimum `44×44px` (`min-h-11 min-w-11` or expanded `before:` hit area) for all interactive controls.
- **Transitions:** Scope to specific properties (`transition-colors`, `transition-transform`, `transition-[transform,background-color,box-shadow]`). Avoid `transition-all`.
- **Reduced motion:** Gate decorative and spatial animations inside `@media (prefers-reduced-motion: no-preference)`. Never apply a global `0.01ms !important` rule that breaks functional state feedback.
