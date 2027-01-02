# Start Session & Live Session Parity

Compared in a browser build (`390×844`, 2× scale) against the running PWA on parity slot 5 using Dumbledore's Army / Triwizard Cup / Order of the Phoenix seed data (`scripts/parity/seeds/33-live-session.mjs`, `scripts/parity/screens/33-live-session.mjs`).

| Screen | Capture | What was compared & any difference left |
| --- | --- | --- |
| Start Session — Step 1 (Format) | [live-new-format.png](images/live-new-format.png) | Format cards, icons, Session Date picker, and Start buttons match. Inner-screen bottom tab bar is deferred to Wave 2. |
| Start Session — Step 2 (Attendance) | [live-new-attendance.png](images/live-new-attendance.png) | Court drawing, Active Courts stepper, per-court size menus, Select All / Clear, player ratings, pin toggles, Add button, and sticky Continue bar match. |
| Start Session — Step 3 (Pairings) | [live-new-pairings.png](images/live-new-pairings.png) | Stay Together two-menu picker, Add Pair button, empty/list state, and sticky Start Session bar match. |
| Live Session — Active Round (Organizer) | [live-round-active.png](images/live-round-active.png) | Group badge, editable title, `+ Add Game`, `Reshuffle`, Sitting / Stats / Up Next strip, recorded vs active court cards, `YOU` and `Serves first` pills, Win/Won buttons, and sticky Round Progress bar match. |
| Live Session — Active Round (Scrolled) | [live-round-active-scrolled.png](images/live-round-active-scrolled.png) | Compact sticky scroll header reveals at the same scroll distance (`64px` on both PWA and mobile) with Back, `ROUND 2`, Settings, and `···` controls. |
| Live Session — Up Next Drawer | [live-round-upnext.png](images/live-round-upnext.png) | Expanding `Up Next (R3)` flips the chevron and shows the Round 3 lineup preview, `Reroll R3`, and Sitting Next row identically. |
| Live Session — Lineup Proposal | [live-lineup-proposal.png](images/live-lineup-proposal.png) | Round header (`+ Add Game`, `Manual Edit`), `Variety` selector (`Balanced` / `Varied` / `Wild`), court cards with `Serves first` and `New Duo` pills, sitting pool, and sticky `Reshuffle` + `Start Round` bar match. |
| Session Settings — Attendance | [live-settings-attendance.png](images/live-settings-attendance.png) | Search + `Add` row, Present / Not here sections, avatars, single-line DUPR ratings, Present / Left toggles, and sticky footer match. |
| Session Settings — Courts | [live-settings-courts.png](images/live-settings-courts.png) | Pinned live capacity banner, Quick Presets math cards, Active Courts stepper, and per-court size dropdowns match and save directly via `/api/v1`. |
| Session Settings — Partners | [live-settings-partners.png](images/live-settings-partners.png) | Stay Together editor with active pair + Remove, and Partner Requests list with pending count, Refresh, Approve, and Decline match (mobile renders Approve with the lime accent fill). |
| Session Settings — Prefs | [live-settings-prefs.png](images/live-settings-prefs.png) | Matchup Confirmation, First Server Indicator, and Manual Edit Prompts toggles match and persist via `/api/v1/profile/ui-preferences`. |
| Live Session — Add Pickup Game | [live-pickup-dialog.png](images/live-pickup-dialog.png) | Doubles/Singles switcher, Team 1 & Team 2 player dropdowns and score inputs, rated checkbox, and Cancel / Submit Game actions match. |
| Live Session — Player View | [live-player-view.png](images/live-player-view.png) | Non-organizer view shows `Live Games` pill, lime `You're on Court 2` card, Stats-only utility strip, and boxed read-only scores (`11`, `7`, `In Play`). The serve drawing matches, plays once per game and replays on tap. |
| Live Session — Sitting Out | [live-player-sitting.png](images/live-player-sitting.png) | White `You're sitting out` card with the bench drawing matches. |
| Live Session — Waiting for Round | [live-waiting-player.png](images/live-waiting-player.png) | Non-organizer waiting card (`Waiting for Next Round`) and `MyAttendanceSection` (`I'm leaving after this round`) match. The dink rally drawing matches. |

## Notes

- All pairs above were compared in a browser build (`expo start --web`), not verified on a physical iOS/Android device.
- Native-only details (hardware back handler for unsaved drafts, native Share sheet, haptics, keyboards, and safe areas) still require simulator/device checks.
- Offline score draft persistence (`loadScoreDrafts` / `saveScoreDrafts`) and `flushOfflineQueue` remain wired; offline round-completion replay belongs to Wave 2 via `submitRound` (`apps/mobile/src/components/sessions/live/submit-round.ts`).
