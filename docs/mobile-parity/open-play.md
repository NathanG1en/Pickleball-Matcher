# Open Play and Session Summary Parity (`#353`)

All states below were **compared in a browser build** of `apps/mobile` side by side against the PWA (`apps/web`) at `390×844` using `scripts/parity/` against seeded Harry Potter / Dumbledore's Army fixtures (`scripts/parity/seeds/34-open-play.mjs` and `scripts/parity/screens/34-open-play.mjs`). Native-only behaviors (iOS/Android safe areas, keyboards, haptics, and sheet physics) have not been tested on a physical device or simulator yet.

Shared platform differences across all pairs:
- The PWA renders its bottom tab bar on `/g/[groupId]/sessions/[sessionId]`; the Expo Router stack pushes session screens above the tab navigator.
- Modal scrims use a solid translucent scrim on mobile rather than CSS `backdrop-filter: blur(...)`.
- Static highlight cards omit drop shadows on mobile to follow `AGENTS.md` (interactive-only shadows).

## Open Play (Live)

| State | Side-by-side pair | What was compared & differences left |
| :--- | :--- | :--- |
| Host view | [open-play-host.png](images/open-play-host.png) | Top bar (`Group`, `Leave Session`, `···`), header with inline rename & auto-end copy, checked-in chips (`You`, `×`, `+9 more`), Submit Game card, and Games Played with duplicate warnings; matches PWA. |
| Host scrolled header | [open-play-host-scrolled.png](images/open-play-host-scrolled.png) | Compact scroll header reveals at `64px` on both apps with back button, title, `Leave`, and `···`. |
| Organizer view | [open-play-organizer.png](images/open-play-organizer.png) | Organizer (`Hermione Granger`) sees `Leave Session`, `···`, `×` remove buttons on other players, and duplicate alerts; matches PWA. |
| Member view | [open-play-member.png](images/open-play-member.png) | Checked-in member (`Ron Weasley`) sees `Leave Session` without `···`, no `×` remove buttons, and no duplicate alerts; matches PWA. |
| Member scrolled header | [open-play-member-scrolled.png](images/open-play-member-scrolled.png) | Compact scroll header reveals at `64px` on both apps with back button, title, and `Leave` (no `···`). |
| Not checked in | [open-play-not-checked-in.png](images/open-play-not-checked-in.png) | Member not checked in (`Draco Malfoy`) sees `Join Open Play` banner, checked-in chips, check-in notice inside Submit Game, and Games Played; matches PWA. |
| Options menu (`···`) | [open-play-menu.png](images/open-play-menu.png) | Anchored popover with `Import Players`, `Rename Session`, `Change Date`, `Duplicate Session`, divider, `End Session`, and `Delete Session`; matches PWA. |
| Expanded checked-in chips | [open-play-chips-open.png](images/open-play-chips-open.png) | Tapping `+9 more` reveals all 12 checked-in chips with ratings, `×` controls, and `Show less`; matches PWA. |
| Player slot picker | [open-play-player-menu.png](images/open-play-player-menu.png) | Filterable player dropdown with flipped chevron, `Filter players...` input, alphabetically sorted options, and `(Selected)` marker; matches PWA. |
| Filled 2v2 game | [open-play-filled.png](images/open-play-filled.png) | Selected teams, `Won`/`Win` crown toggle, scores (`11`/`7`), and active `Rotate` button; matches PWA (browser build adds native focus outline on focused score input). |
| Rotated partners | [open-play-rotated.png](images/open-play-rotated.png) | Tapping `Rotate` swaps partners (`Harry & Ron` vs `Hermione & Cho`), clears scores, and displays the `Partners rotated!` toast; matches PWA. |
| Duplicate game dialog | [open-play-duplicate.png](images/open-play-duplicate.png) | Submitting a matching game opens `Same game?` with stacked full-width `It's a Duplicate` and `It's a New Game` actions; matches PWA. |
| Validation error | [open-play-error.png](images/open-play-error.png) | Submitting incomplete players displays `Please select all players for both teams.` inside the header error box; matches PWA. |
| Singles (`1v1`) format | [open-play-singles.png](images/open-play-singles.png) | Switching to `1v1` collapses to `Player 1` and `Player 2` single-slot blocks and hides `Rotate`; matches PWA. |
| Edit game inline | [open-play-edit-game.png](images/open-play-edit-game.png) | Inline `Edit Game 1` form with `Doubles`/`Singles`/`2v1` toggle, player selectors, score inputs, `Cancel`, and `Save Changes`; matches PWA. |
| Delete game dialog | [open-play-delete-game.png](images/open-play-delete-game.png) | `Delete this game?` confirmation with `Keep game` and `Delete game`; matches PWA. |
| Add Player sheet (Find) | [open-play-add-player.png](images/open-play-add-player.png) | `Add Player or Guest` bottom sheet with `Find Player` / `Add Guest` tabs, search box, `In This Group`, `Guests from your other groups`, `+ Add` buttons, and `Show all (18)`; matches PWA. |
| Add Player sheet (Guest) | [open-play-add-guest.png](images/open-play-add-guest.png) | `Add Guest` tab with name + `M`/`F` toggle, rating slider (`3.50`, skill description), `Also saved to group roster.`, and `+ Add Guest`; matches PWA. |
| Rename Session dialog | [open-play-rename.png](images/open-play-rename.png) | `Rename Session` dialog with `Session Name` field, `Cancel`, and `Save`; matches PWA. |
| Change Session Date dialog | [open-play-date.png](images/open-play-date.png) | `Change Session Date` dialog; PWA uses native `<input type="date">` while mobile renders an inline month calendar (`SessionDateCalendar`) because React Native has no native date input. |
| End Session dialog | [open-play-end.png](images/open-play-end.png) | `End this session?` confirmation with `Keep playing` and `End session`; matches PWA. |
| Inline title edit | [open-play-name-edit.png](images/open-play-name-edit.png) | Tapping the pencil icon opens inline session name editing with `Save` and `Cancel`; matches PWA (browser build adds focus ring on focused input). |

## Session Summaries (Open Play & Regular)

| State | Side-by-side pair | What was compared & differences left |
| :--- | :--- | :--- |
| Completed Open Play (host) | [summary-open-play.png](images/summary-open-play.png) | Unboxed header, 3-column stats (`2h 15m`, `6`, `10`), `Your Session` card (time there, rating change, tired Relly), Highlights carousel, Standings (10 players), `Revise Session`, and Games Played; matches PWA. |
| Completed Open Play scrolled | [summary-open-play-scrolled.png](images/summary-open-play-scrolled.png) | Compact scroll header reveals at `64px` on both apps with back button, `WINTER OPEN PLAY`, and `···`. |
| Completed Open Play (member) | [summary-open-play-member.png](images/summary-open-play-member.png) | Member (`Luna Lovegood`) sees no `···` or `Revise Session`, `celebrate` Relly with `+0.057` rating gain, and lime-highlighted own name in Games Played; matches PWA. |
| Completed Open Play menu | [summary-open-play-menu.png](images/summary-open-play-menu.png) | `···` menu shows `Import Players`, `Rename Session`, `Change Date`, `Duplicate Session`, and `Delete Session` (no `End Session`); matches PWA. |
| Completed Open Play (empty) | [summary-open-play-empty.png](images/summary-open-play-empty.png) | Zero-game session shows `wave` Relly, `Your rating didn't change this session.`, 2-player standings, `Revise Session`, and `confused` Relly empty state; matches PWA. |
| Revise Session (`Add Game`) | [summary-revise.png](images/summary-revise.png) | `Revise Session` bottom sheet opens on `Add Game` with `Players (9)` tab and check-in notice (host left early in seed); matches PWA. |
| Revise Session (`Players`) | [summary-revise-players.png](images/summary-revise-players.png) | `Players (9)` tab with `+ Add` and checked-in chips; mobile caps chips at 3 rows with `+4 more` (matching the live card) while the PWA shows all 9 uncollapsed inside the sheet. |
| Highlights: Most Wins | [summary-highlights-wins.png](images/summary-highlights-wins.png) | Paging to slide 2 shows `Most Wins` (`Harry Potter`, `3W – 1L · 75% win rate`) with warm yellow-peach gradient and middle pager dot active; matches PWA. |
| Highlights: Most Partners | [summary-highlights-partners.png](images/summary-highlights-partners.png) | Paging to slide 3 shows `Most Partners` (`3 Partners`, `4-Way Tie`, `Cho Chang · Ginny Weasley`, `+2 more players ›`) with lime-mint gradient and last pager dot active; matches PWA. |
| Completed Regular Session (host) | [summary-regular.png](images/summary-regular.png) | Unboxed header, 4-column stats (`2` courts, `4` rounds, `7` games with `1 cancelled`, `9` players), `Your Session` card (`celebrate` Relly, `+0.021`), Highlights, Standings (9 players), and Rounds with sit-outs & `Show All 4 Rounds`; matches PWA (`+0.021` pill fits on one line on mobile vs wrapping on PWA). |
| Completed Regular scrolled | [summary-regular-scrolled.png](images/summary-regular-scrolled.png) | Compact scroll header reveals at `64px` on both apps with back button, `YULE BALL CLUB`, and `···`. |
| Completed Regular (member) | [summary-regular-member.png](images/summary-regular-member.png) | Member (`Luna Lovegood`) sees no `···` or edit icons, `tired` Relly (`-0.087`), and own name highlighted in lime; matches PWA. |
| Completed Regular (`My Games`) | [summary-regular-mine.png](images/summary-regular-mine.png) | `My Games` filter narrows each round to matches the viewer played and hides sit-out lines; matches PWA. |
| Completed Regular inline edit | [summary-regular-edit.png](images/summary-regular-edit.png) | Tapping the edit pencil expands score inputs, `Save Score`, `Cancel Match`, and `Close` inline on the match card; matches PWA. |
| Completed Regular menu | [summary-regular-menu.png](images/summary-regular-menu.png) | `···` menu shows `Rename Session`, `Duplicate Session`, and `Delete Session`; matches PWA. |
| Delete Session dialog | [summary-delete.png](images/summary-delete.png) | `Delete Session` confirmation with session label, warning copy, `Cancel`, and `Delete Session`; matches PWA. |
| Duplicate Session dialog | [summary-duplicate.png](images/summary-duplicate.png) | `Duplicate Session` confirmation with session label, attendance copy note, `Cancel`, and `Duplicate Session`; matches PWA. |
