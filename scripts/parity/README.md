# PWA and mobile comparison screenshots

Runs the PWA and a browser build of the mobile app against the same throwaway local database, then saves side-by-side screenshots. All names come from the seeds: a Harry Potter themed club called Dumbledore's Army.

```bash
node scripts/parity/up.mjs --slot 1        # database, seed data, PWA and mobile app
node scripts/parity/capture.mjs --slot 1   # every screen, or --only home,group
node scripts/parity/down.mjs --slot 1      # stop the servers (add --drop to delete the database)
```

Each slot has its own database and ports, so several checkouts can run at once. Slot `N` serves the PWA on `31N0` and the mobile app on `31N1`. At most three run together; `up` waits for a free turn, so stop yours as soon as you have your captures. It needs PostgreSQL 14 or newer (`initdb` and `pg_ctl` on the PATH). It never reads `.env.local` and never connects to Neon.

- **Seeds:** `seeds/*.mjs` run in name order. Each exports `default async (ctx) => {}`, and saves ids for the screens on `ctx.data`.
- **Screens:** `screens/*.mjs` export an array (or a function of the seed data that returns one). See `screens/10-tabs.mjs`. The PWA has no Quick Session page, so those screens are skipped unless one is added locally; see [offline-and-quick-play.md](../../docs/mobile-parity/offline-and-quick-play.md).
- **Output:** pairs are written to `docs/mobile-parity/images/<name>.png`. Use `--out <dir>` for working captures.

The browser build is not a phone. It shows layout, copy, data and most behavior, but not native fonts, keyboards, sheets, safe areas, haptics, sign-in prompts or push alerts. Say "compared in a browser build", never "verified on iPhone".
