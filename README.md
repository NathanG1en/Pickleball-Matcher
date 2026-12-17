# Pickleball Matchmaker

**Fair rounds. Fresh partners. Less time organizing, more time playing.**

An installable, mobile-first PWA for pickleball clubs and recurring groups. Manage attendance, generate balanced court lineups, score games courtside, track Elo-style ratings and partner chemistry, run training plans, and celebrate the season with an interactive Year-End Pickleball Recap.

![Pickleball Matchmaker home screen with account and quick-session options](docs/screenshots/home.webp)

[What you can do](#what-you-can-do) · [Screenshots](#screenshots) · [Run locally](#run-locally) · [Testing](#testing) · [Stack & layout](#stack-and-project-layout) · [Docs](#documentation)

## What you can do

- **Run balanced sessions courtside.** Configure up to 32 courts with Quick Presets (Doubles, Doubles + 2v1, Doubles + Singles) and generate lineups that weigh playing time, consecutive sit-outs, repeat partners and opponents, skill balance, and matchmaking variety (**Balanced / Varied / Wild**).
- **Handle real-world mid-session changes.** Mix rated 2v2 doubles with unrated 2v1 and 1v1 courts, add pickup games (`+ Add Game`), and adjust attendance on the fly. Adding a player during a 0-score round automatically returns to matchup confirmation with them in **Sitting**; adding them after scores are entered places them in **Sitting** with next-round priority.
- **Customize lineups without friction.** Pin regulars per group across roster and session attendance views, pair friends with **Stay Together** or organizer-approved partner requests, toggle the **First Server** indicator, and drag/tap to swap players in **Manual Edit** (with compact confirmation dialogs and account-synced *"Don't ask me again"* preferences).
- **Keep rounds moving.** Enter scores per court, batch-save results, or use **Save & Start** to record scores and launch the next round in one tap—with an upcoming lineup preview and a 4-tab **Session Settings** modal (**Attendance**, **Courts**, **Partners**, **Prefs**).
- **Correct mistakes safely.** Edit historical scores, cancel matches, edit an in-progress round's lineup, or undo/reshuffle a round. Deterministic global rating and chemistry replay keeps derived history consistent.
- **Play any format.** Run structured matchmaking sessions, **Open Play** for flexible score logging, **Tournaments** for bracket play, or **Quick Sessions** without creating an account.
- **Train between sessions.** Use the **Training Hub** (`/training`) to browse the categorized drill library, build personal or group training plans with editable target benchmarks, log practice sessions on a calendar, and send partner drill requests.
- **Relive the season.** Open the **Year-End Pickleball Recap** (`/recap`) for an interactive, story-style deck of custom matchday posters—including an animated court rally, 2026 Court Calendar heatmap, Partner in Crime, Nemesis, Plot Armor, Rating Journey, and one-tap PNG share cards.
- **Manage clubs & profiles.** Sign in with username/password or **Google OAuth** (with email recovery via Neon Auth), customize player avatars (colors & icons), view competition-ranked group leaderboards with hidden-rating masking, appoint co-organizers with granular permissions, and control group and profile privacy.

Built for one-handed courtside use with a high-contrast neobrutalist aesthetic, mobile bottom sheets, a sticky thumb-reachable action bar, an interactive onboarding walkthrough, and reduced-motion support.

## Screenshots

Captured from a local instance with a fictional **Riverside Pickleball Club** and demo accounts. No production player data is shown. Click a screenshot to view it at full size.

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Group dashboard</strong><br>
      Manage the roster, pin regulars, view competition-ranked leaderboards, and organize your club.<br><br>
      <a href="docs/screenshots/group-dashboard.webp"><img src="docs/screenshots/group-dashboard.webp" alt="Riverside club dashboard with a searchable roster and player ratings" width="100%"></a>
    </td>
    <td width="50%" valign="top">
      <strong>Session setup</strong><br>
      Pick Quick Presets or custom court sizes and check in attending players.<br><br>
      <a href="docs/screenshots/session-setup.webp"><img src="docs/screenshots/session-setup.webp" alt="Session setup with two doubles courts and twelve selected players" width="100%"></a>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <strong>Round lineups</strong><br>
      Review teams, sitting players, First Server indicators, and matchmaking variety.<br><br>
      <a href="docs/screenshots/round-lineup.webp"><img src="docs/screenshots/round-lineup.webp" alt="Generated doubles lineups on two courts with four players sitting out" width="100%"></a>
    </td>
    <td valign="top">
      <strong>Score entry</strong><br>
      Enter court results and save them together before starting the next round.<br><br>
      <a href="docs/screenshots/score-entry.webp"><img src="docs/screenshots/score-entry.webp" alt="Organizer score entry with two court results and Save All and Save and Start controls" width="100%"></a>
    </td>
  </tr>
  <tr>
    <td valign="top">
      <strong>Player profile</strong><br>
      Track your rating history, partner chemistry, match results, and groups.<br><br>
      <a href="docs/screenshots/player-profile.webp"><img src="docs/screenshots/player-profile.webp" alt="Demo player profile showing current rating, chemistry spotlight, and match statistics" width="100%"></a>
    </td>
    <td valign="top">
      <strong>Session summary</strong><br>
      Look back at highlights, rating spotlight, and each player's results.<br><br>
      <a href="docs/screenshots/session-summary.webp"><img src="docs/screenshots/session-summary.webp" alt="Completed session showing game totals and closest-game, wins, and partnership highlights" width="100%"></a>
    </td>
  </tr>
</table>

<details>
<summary><strong>On your phone</strong> — scoring with the sticky action bar within reach</summary>
<br>
<img src="docs/screenshots/mobile-scoring.webp" alt="Mobile score entry with large score inputs and a sticky Save All and Save and Start action bar" width="390">
</details>

## A typical club session

1. Create a player account (or sign in with Google) and set up a group, then add registered players or guests.
2. Start a session, select attendees and court presets, and optionally pair friends with **Stay Together**.
3. Review the proposed lineup, reshuffle or make swaps in **Manual Edit**, then start the round.
4. Enter results and tap **Save & Start** to advance. Adjust attendance or courts mid-session as people arrive or leave.
5. End the session to review the highlights carousel, rating changes, and full match history—and check your **Pickleball Recap** at the end of the season.

## Run locally

### Prerequisites

- Node.js **22.12.0 or newer** and npm.
- PostgreSQL. A local Docker container works; a separate Neon development branch also works.

### 1. Install dependencies

```bash
npm install
cp .env.example .env.local
```

### 2. Start a local database

If you already have a development database, use its connection string instead. Otherwise:

```bash
docker run -d \
  --name pickleball-postgres \
  -e POSTGRES_USER=postgres \
  -e POSTGRES_PASSWORD=local-dev-only \
  -e POSTGRES_DB=pickleball \
  -p 127.0.0.1:54322:5432 \
  postgres:17-alpine
```

### 3. Configure `.env.local`

Set `DATABASE_URL` to your development database. For the container above:

```dotenv
DATABASE_URL=postgresql://postgres:local-dev-only@127.0.0.1:54322/pickleball
PLAYER_SESSION_SECRET=replace-with-an-independent-random-secret
ORGANIZER_SESSION_SECRET=replace-with-an-independent-random-secret
ORGANIZER_FINGERPRINT_SECRET=replace-with-an-independent-random-secret
SESSION_COOKIE_SECURE=false
```

Generate a different secret for each secret variable; each must contain at least 32 bytes:

```bash
openssl rand -hex 32
```

Keep environment files and database credentials out of Git. Use secure cookies (`SESSION_COOKIE_SECURE=true`) for HTTPS deployments. Optional Neon Auth / Google OAuth environment variables can be configured for email verification, password reset, and Google sign-in.

### 4. Migrate and start

```bash
npm run db:migrate
npm run dev
```

Open [localhost:3000](http://localhost:3000), create a player account, and create your first group. Its creator becomes the host and is automatically included in the roster.

## Testing

Fast checks:

```bash
npm run lint
npm run typecheck
npm test
npm run test:simulation
```

Database integration and browser tests require a **separate test database**. For the disposable local container above:

```bash
export DATABASE_URL='postgresql://postgres:local-dev-only@127.0.0.1:54322/pickleball'
export TEST_DATABASE_URL='postgresql://postgres:local-dev-only@127.0.0.1:54322/test_db'
export DISPOSABLE_POSTGRES_TESTS=1

node scripts/create-test-db.js
npm run db:migrate:test
npx playwright install chromium

npm run test:integration
npm run test:e2e -- --workers=4
```

These suites create and modify test data; keep them off production and shared development databases. The browser suite covers desktop and mobile Chrome, organizer permissions, corrections, training, accessibility, failure recovery, and concurrent submissions. Its local server defaults to port **3100**.

The maintenance suite creates its own temporary database on an explicitly supplied local PostgreSQL server:

```bash
MAINTENANCE_TEST_ADMIN_URL="$DATABASE_URL" npm run test:maintenance
```

[GitHub Actions CI](.github/workflows/ci.yml) defines the complete lint, typecheck, unit, simulation, integration, maintenance, build, and browser gates.

## Stack and project layout

| Layer | Technology |
| --- | --- |
| Application | Next.js 16 App Router (PWA), React 19, TypeScript |
| Styling & Mobile UI | Tailwind CSS 4, `react-modal-sheet`, Barlow Condensed, Atkinson Hyperlegible |
| Persistence | PostgreSQL / Neon with `postgres.js` |
| Authentication | Player accounts (bcrypt + signed HTTP-only cookies), Google OAuth, Neon Auth email recovery |
| Hosting | Cloudflare Workers through OpenNext |
| Verification | Vitest, Playwright, axe accessibility checks |

```text
src/app/                 Routes and server actions (sessions, groups, players, training, recap)
src/components/          Shared UI, session screens, training hub, onboarding, and recap posters
src/lib/domain/          Session workflows, ratings, leaderboards, avatars, and chemistry replay
src/lib/matchmaking/     Lineup generation, fairness scoring, court presets, and Stay Together
src/lib/recap/           Season recap engine, story book builder, and PNG share-card renderer
src/lib/preferences/     Account-backed ui_preferences schema and dismissible prompt classes
src/lib/onboarding/      Interactive onboarding walkthrough steps
src/lib/db/              PostgreSQL repositories
migrations/              Database migrations
scripts/maintenance/     Controlled starting-rating corrections
tests/                   Unit, component, simulation, integration, and E2E suites
docs/                    Page specs, architecture notes, operations guides, and benchmarks
```

Matchmaking weights and the search iteration budget live in [`src/lib/matchmaking/config.ts`](src/lib/matchmaking/config.ts).

## Deployment

The repository includes an OpenNext/Cloudflare Workers configuration and a [deployment workflow](.github/workflows/deploy-cloudflare.yml) triggered by pushes to `development`.

```bash
npm run build:worker     # Build the Worker bundle
npm run preview:worker   # Build and preview with Wrangler
npm run deploy:worker    # Build and deploy with Wrangler
```

Configure the target database and authentication secrets in the deployment environment. Production deploys on Netlify (`[context.production]` in `netlify.toml`) and Cloudflare Workers (`.github/workflows/deploy-cloudflare.yml` when `DATABASE_URL` or `DATABASE_URL_UNPOOLED` is configured in GitHub Actions secrets) automatically run `npm run db:migrate` before building/deploying, skipping already-applied migrations safely with a Postgres advisory lock.

## Documentation

### System & architecture docs
- [Matchmaking system](docs/matchmaking-system.md)
- [Stay Together partners](docs/stay-together-partners.md)
- [Elo rating system and displayed ratings](docs/elo-rating-system.md)
- [Partner chemistry and privacy](docs/synergy-and-privacy-system.md)
- [Controlled starting-rating maintenance](docs/operations/rating-maintenance.md)
- [Organizer performance benchmarks](docs/benchmarks/2026-10-31-current-club-profile.md)

### User-facing page docs
- [Home](docs/pages/home.md) · [Auth](docs/pages/auth.md) · [Groups](docs/pages/groups.md) · [Sessions](docs/pages/sessions.md) · [Profile](docs/pages/profile.md) · [Players](docs/pages/players.md) · [Training](docs/pages/training.md) · [Recap](docs/pages/recap.md) · [Tournaments](docs/pages/tournaments.md)
