# Mobile Parity — Tournaments (`#354`)

Compared in a browser build (`390×844` viewport via `node scripts/parity/capture.mjs --slot 4`) against the PWA using the throwaway local seed in `scripts/parity/seeds/32-tournaments.mjs` (**Triwizard Tournament** in progress across Men's Singles, Women's Singles, and Mixed Doubles; **House Cup** completed team clash). **Not yet checked on a device or iOS simulator.**

## Side-by-side comparisons

| Screen / State | Capture | What was compared & differences left |
| :--- | :--- | :--- |
| Format chooser (Step 1) | [tournament-new.png](images/tournament-new.png) | Header, step pill, Division Brackets & Team Tournament cards, dark CTAs. Matches PWA; mobile hides the bottom tab bar on pushed stack routes. |
| Create division tournament (top) | [tournament-new-bracket.png](images/tournament-new-bracket.png) | Step 2 header, tournament name input, division checkboxes, entrant counts, sticky bottom CTA bar. Matches PWA; mobile renders "Create Tournament →" on one line without the bottom tab bar. |
| Create division tournament (scrolled) | [tournament-new-bracket-scrolled.png](images/tournament-new-bracket-scrolled.png) | Compact scroll header (`NEW TOURNAMENT`, `2/2`, back button) triggers at `64px` on both PWA and mobile. Matches PWA. |
| Create division tournament (full) | [tournament-new-bracket-full.png](images/tournament-new-bracket-full.png) | All 5 divisions selected, full 12-player roster with gender/rating badges, Add Guest form & rating slider, active lime CTA bar. Matches PWA. |
| Create team tournament (top) | [tournament-new-team.png](images/tournament-new-team.png) | Step 2 header, team tournament name input, player chips, Add Guest form and rating slider. Matches PWA. |
| Create team tournament (scrolled) | [tournament-new-team-scrolled.png](images/tournament-new-team-scrolled.png) | Compact scroll header (`TEAM TOURNAMENT`, `2/2`, back button) triggers at `64px` on both PWA and mobile. Matches PWA. |
| Create team tournament (full) | [tournament-new-team-full.png](images/tournament-new-team-full.png) | Pre-formed doubles pairs (auto-paired), partner lock selects, Auto-Balance Teams, Team Fire & Team Ice rosters, Move/Remove controls, Create CTA. Matches PWA (PWA scrolled slightly after tapping Auto-Balance). |
| Bracket tournament (organizer) | [tournament-bracket.png](images/tournament-bracket.png) | Header card, Active Tournament pill, overflow menu, inline rename icon, Mark Finished CTA, division tabs, Reshuffle Matchups, Quarterfinals round & bye cards. Matches PWA. |
| Bracket tournament (scrolled) | [tournament-bracket-scrolled.png](images/tournament-bracket-scrolled.png) | Compact scroll header (`TRIWIZARD TOURNAMENT`, `Active Tournament` lime pill) triggers at `352px` on both PWA and mobile. Matches PWA. |
| Bracket tournament (full) | [tournament-bracket-full.png](images/tournament-bracket-full.png) | Quarterfinals and Semifinals match cards across Skipped, Done, In Play, and Waiting states with inline score inputs, Save, Reset Winner, and Edit links. Matches PWA. |
| Bracket champion banner | [tournament-bracket-champion.png](images/tournament-bracket-champion.png) | Women's Singles tab with lime champion card, bracket-to-trophy line illustration, and winner badge. Matches PWA. |
| Bracket tournament (member view) | [tournament-bracket-member.png](images/tournament-bracket-member.png) | Non-organizer view (`hermione`): read-only header and match cards with organizer controls (rename, menu, Mark Finished, Reshuffle, Edit, Save) hidden. Matches PWA. |
| Tournament options menu | [tournament-menu.png](images/tournament-menu.png) | Anchored popover under `…` with Finish Tournament and Delete Tournament items. Matches PWA. |
| Delete tournament confirmation | [tournament-delete.png](images/tournament-delete.png) | Confirmation dialog copy, Cancel and destructive Delete Tournament buttons. Matches PWA; mobile uses a dark translucent scrim instead of backdrop blur. |
| Inline rename tournament | [tournament-rename.png](images/tournament-rename.png) | Inline TextInput with Save and Cancel buttons inside header card. Matches PWA (browser build shows default focus outline on the auto-focused input). |
| Reshuffle Round 1 confirmation | [tournament-reshuffle.png](images/tournament-reshuffle.png) | Confirmation dialog copy, Cancel and red Reshuffle button. Matches PWA (dark scrim instead of backdrop blur). |
| Edit match dialog | [tournament-edit-match.png](images/tournament-edit-match.png) | Participant 1 & 2 selectors, Score 1 & 2 inputs, close button, Cancel and lime Save Matchup CTA. Matches PWA (dark scrim instead of backdrop blur). |
| Bracket score validation error | [tournament-score-error.png](images/tournament-score-error.png) | Submitting empty scores shows "Please enter scores for both participants." Mobile displays the error inline on the match card to keep scroll position; PWA shows a top-of-page alert banner. |
| Team tournament (organizer) | [tournament-team.png](images/tournament-team.png) | Header card, Completed pill, Gryffindor vs Slytherin scoreboard (2–1, 30 vs 26 total points, Winner badge), Match Lines & Courts header, `+ Add Deciding Line`, Line 1 card. Matches PWA. |
| Team tournament (scrolled) | [tournament-team-scrolled.png](images/tournament-team-scrolled.png) | Compact scroll header (`HOUSE CUP`, `Completed` pill) triggers at `176px` on both PWA and mobile. Matches PWA. |
| Team tournament (full) | [tournament-team-full.png](images/tournament-team-full.png) | All 3 lines (two 2v2 Doubles, one 1v1 Singles) with tinted team boxes, final scores, and Edit Score & Players buttons. Matches PWA. |
| Team tournament (member view) | [tournament-team-member.png](images/tournament-team-member.png) | Non-organizer view (`hermione`): scoreboard and all 3 lines with rename, menu, `+ Add Deciding Line`, and Edit buttons hidden. Matches PWA. |
| Team line score dialog | [tournament-team-score.png](images/tournament-team-score.png) | Score dialog for Line 1 - Doubles with team-colored labels, numeric score inputs, Save Score and Cancel buttons. Matches PWA (dark scrim instead of backdrop blur). |
| Add deciding line dialog | [tournament-team-add-line.png](images/tournament-team-add-line.png) | Add Match Line / Dreambreaker dialog with line name input, 2v2 Doubles / 1v1 Singles radio options, Add Line and Cancel buttons. Matches PWA (custom ink radio indicator instead of browser default; dark scrim instead of backdrop blur). |

## Remaining differences & follow-ups
- **Stack navigation:** Pushed tournament screens on mobile intentionally hide the bottom tab bar, matching other pushed group screens (sessions, polls).
- **Modal backdrop:** React Native `Modal` uses a dark translucent scrim rather than CSS `backdrop-filter: blur()`.
- **Inline score validation:** Bracket match score errors render inside the active match card on mobile rather than jumping to a top-of-page banner.
- **Native verification:** Still needs a pass on an iOS/Android device or simulator for native fonts, keyboards, safe areas, and haptics.
