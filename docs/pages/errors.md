# Error & Not Found Pages

Shown instead of a page when it doesn't exist or fails to load. All three use the shared `RouteStatusPage` (`src/components/errors/route-status-page.tsx`), built from `EmptyState` and `buttonVariants`: a centered dashed card with a heading, one sentence and its actions.

## Not found — `src/app/not-found.tsx`

- **When**: any URL that matches no route (HTTP 404), and any page that calls `notFound()`, such as an unknown player profile (`/players/[username]`), an unknown drill, guest share link or poll, or `/recap` while signed out.
- **Shows**: Relly (`confused`), **Page not found** — "This page doesn't exist, or the link is out of date." — and a primary **Go home** button (`/`).
- Renders inside the root layout, so the navigation bar is still there.

## Something went wrong — `src/app/error.tsx` & `src/app/g/[groupId]/error.tsx`

- **When**: a page below the root layout throws while rendering, on the server or in the browser.
- **Shows**: Relly (`sad`), **Something went wrong** — "This page couldn't load. Try again, or head back home." — with a primary **Try again** button and a secondary **Go home** button. Inside a group (`/g/[groupId]/*`), `src/app/g/[groupId]/error.tsx` offers a secondary **Back to group** button (`/g/[groupId]`) instead of sending the player back home.
- **Try again** calls Next's `retry()`, which re-fetches and re-renders the failed page. If that succeeds the page replaces the error.
- **Reference**: when the error came from the server, a short `Reference: <digest>` line is shown. It matches the server log entry for the error; the error's own message is never shown.
- The navigation bar stays usable.

## App failed to load — `src/app/global-error.tsx`

- **When**: the root layout itself fails (for example, the navigation can't render). It replaces the whole document, so it brings its own `<html>`, `<body>`, global styles and fonts, and sets the tab title to "Something went wrong · Relly".
- **Shows**: the same card as above with "The app couldn't load. Try again, or head back home." There's no navigation bar, since the layout is what failed.
