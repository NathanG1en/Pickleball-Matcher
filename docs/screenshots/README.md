# App Screenshots

Updated on December 31, 2026 at commit `04d9b216`, using an isolated test database (`TEST_DATABASE_URL`) and fictional demo data (Sunday Dinkers, Alex Rivera, and demo guest players).

## README Gallery (`docs/screenshots/`)

These files are linked directly from the root `README.md`. Keep the filenames below so README links continue to work.

| File | Screen | Notes |
| --- | --- | --- |
| [`home.webp`](home.webp) | Public landing page | Refreshed from `pages/01-home-logged-out.webp` |
| [`group-dashboard.webp`](group-dashboard.webp) | Group and roster management | Refreshed from `pages/13-group-dashboard.webp` |
| [`session-setup.webp`](session-setup.webp) | Court configuration and attendance | Refreshed from `pages/16-session-new.webp` |
| [`round-lineup.webp`](round-lineup.webp) | Proposed teams and sit-out rotation | Refreshed from `pages/17-session-active.webp` |
| [`score-entry.webp`](score-entry.webp) | Organizer score entry | Retained from previous capture |
| [`player-profile.webp`](player-profile.webp) | Player profile, rating, and statistics | Refreshed from `pages/09-players-own-profile.webp` |
| [`session-summary.webp`](session-summary.webp) | Completed-session totals and highlights | Retained from previous capture |
| [`mobile-scoring.webp`](mobile-scoring.webp) | Narrow-screen scoring and sticky actions | Retained from previous capture |

## Full Page Gallery (`docs/screenshots/pages/`)

Full-page desktop (`1280 × 800`) WebP captures of all 32 Next.js App Router pages (33 captures, including both logged-out and logged-in states of `/`). Matching mobile (`390 × 844` @2x) captures for every page live in `docs/screenshots/pages/mobile/` using the same filenames.

### Landing & Authentication

| File | Route | Screen | Notes |
| --- | --- | --- | --- |
| [`01-home-logged-out.webp`](pages/01-home-logged-out.webp) | `/` | Home (Logged Out) | |
| [`02-player-login.webp`](pages/02-player-login.webp) | `/player-login` | Player Login | |
| [`03-player-signup.webp`](pages/03-player-signup.webp) | `/player-signup` | Player Sign Up | |
| [`04-forgot-password.webp`](pages/04-forgot-password.webp) | `/forgot-password` | Forgot Password | |
| [`05-reset-password.webp`](pages/05-reset-password.webp) | `/reset-password` | Reset Password | |
| [`06-verify-email.webp`](pages/06-verify-email.webp) | `/verify-email` | Verify Email | |
| [`33-player-signup-finish.webp`](pages/33-player-signup-finish.webp) | `/player-signup/finish` | Finish Google Sign Up | Redirects to `/player-login` without an active Google OAuth pending-signup cookie |

### Home, Setup & Player Pages

| File | Route | Screen | Notes |
| --- | --- | --- | --- |
| [`07-setup.webp`](pages/07-setup.webp) | `/setup` | Create Group | |
| [`08-home-logged-in.webp`](pages/08-home-logged-in.webp) | `/` | Home (Logged In) | |
| [`09-players-own-profile.webp`](pages/09-players-own-profile.webp) | `/players` | Own Profile | |
| [`10-players-public-profile.webp`](pages/10-players-public-profile.webp) | `/players/[username]` | Public Player Profile | |
| [`11-players-find.webp`](pages/11-players-find.webp) | `/players/find` | Find Players | |
| [`12-players-groups.webp`](pages/12-players-groups.webp) | `/players/groups` | My Groups | |

### Group, Sessions, Polls & Tournaments

| File | Route | Screen | Notes |
| --- | --- | --- | --- |
| [`13-group-dashboard.webp`](pages/13-group-dashboard.webp) | `/g/[groupId]` | Group Dashboard | |
| [`14-group-players.webp`](pages/14-group-players.webp) | `/g/[groupId]/players` | Group Roster | |
| [`15-group-join.webp`](pages/15-group-join.webp) | `/g/[groupId]/join` | Join Group | |
| [`16-session-new.webp`](pages/16-session-new.webp) | `/g/[groupId]/sessions/new` | New Session | |
| [`17-session-active.webp`](pages/17-session-active.webp) | `/g/[groupId]/sessions/[sessionId]` | Active Session | |
| [`18-poll-new.webp`](pages/18-poll-new.webp) | `/g/[groupId]/polls/new` | New Court Poll | |
| [`19-poll-detail.webp`](pages/19-poll-detail.webp) | `/g/[groupId]/polls/[pollId]` | Court Poll Detail | |
| [`20-tournament-new.webp`](pages/20-tournament-new.webp) | `/g/[groupId]/tournaments/new` | New Tournament | |
| [`21-tournament-detail.webp`](pages/21-tournament-detail.webp) | `/g/[groupId]/tournaments/[tournamentId]` | Tournament Bracket | |
| [`22-group-training-plan-new.webp`](pages/22-group-training-plan-new.webp) | `/g/[groupId]/training/plan/new` | New Group Training Plan | |

### Training, Guests & Recap

| File | Route | Screen | Notes |
| --- | --- | --- | --- |
| [`23-training-hub.webp`](pages/23-training-hub.webp) | `/training` | Training Hub | |
| [`24-training-drill-detail.webp`](pages/24-training-drill-detail.webp) | `/training/drills/[challengeId]` | Training Drill Detail | |
| [`25-training-plan-new.webp`](pages/25-training-plan-new.webp) | `/training/plan/new` | New Personal Training Plan | Redirects to `/training` |
| [`26-guest-profile.webp`](pages/26-guest-profile.webp) | `/guests/[shareToken]` | Guest Profile | |
| [`27-guest-claim.webp`](pages/27-guest-claim.webp) | `/guests/[shareToken]/claim` | Claim Guest Profile | |
| [`28-recap.webp`](pages/28-recap.webp) | `/recap` | Player Recap | |
| [`29-recap-design-preview.webp`](pages/29-recap-design-preview.webp) | `/recap-design-preview` | Recap Design Preview | Captured with `?sample=1` |

### MCP Connector & Dev Utility Pages

| File | Route | Screen | Notes |
| --- | --- | --- | --- |
| [`30-connect-sign-in.webp`](pages/30-connect-sign-in.webp) | `/connect/sign-in` | Connect Sign In (MCP) | Returns 404 locally when MCP connector env vars are unset |
| [`31-connect-approve.webp`](pages/31-connect-approve.webp) | `/connect/approve` | Connect Approve (MCP) | Returns 404 locally when MCP connector env vars are unset |
| [`32-neon-auth-test.webp`](pages/32-neon-auth-test.webp) | `/neon-auth-test` | Neon Auth Test (Dev) | |

## Interactive Mascot Mockup Board

To preview and iterate on Relly mascot placements directly on these screenshots, use the configurable board in [`docs/design/mascot-mockup-board/`](../design/mascot-mockup-board/README.md).

## Refreshing Screenshots

Use a disposable or test database (`TEST_DATABASE_URL`) with fictional players only (no personal emails, real names, or secrets). Capture each screen after loading and animations settle, convert to WebP (`cwebp -q 85`), and inspect captures for clipped dialogs, loading indicators, or accidental personal data before committing.
