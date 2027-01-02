# Temporary Quick Session Component

The quick session experience is **currently unrouted and not reachable in the app**. The `/temporary` page and the **Start a Quick Session** link on the signed-out home page have been removed, while the component, supporting types/validation, server action, and unit tests are retained for reference and potential future re-enabling.

The mobile app does have it: see [quick-session.md](pages/quick-session.md). Both use the same rules in `packages/core/src/temporary/session.ts`, and both save through `QuickSessionService`.

## Files Retained

- **Component:** [`src/components/temporary/temporary-group-client.tsx`](../apps/web/src/components/temporary/temporary-group-client.tsx) (`TemporaryGroupClient`)
- **Server Action:** [`src/app/actions/temporary.ts`](../apps/web/src/app/actions/temporary.ts) (`saveTemporaryGroupAction`)
- **Shared rules:** [`packages/core/src/temporary/session.ts`](../packages/core/src/temporary/session.ts)
- **Saving:** [`src/lib/domain/quick-session-service.ts`](../apps/web/src/lib/domain/quick-session-service.ts) (`QuickSessionService`), also behind `/api/v1/quick-sessions`
- **Types:** [`src/lib/temporary/types.ts`](../apps/web/src/lib/temporary/types.ts) (`TemporaryGroupState`, `TemporaryRound`)
- **Validation:** [`src/lib/validation/temporary.ts`](../apps/web/src/lib/validation/temporary.ts) (`saveTemporaryGroupSchema`)
- **Tests:**
  - [`tests/components/temporary-group.test.tsx`](../apps/web/tests/components/temporary-group.test.tsx)
  - [`tests/actions/temporary.test.ts`](../apps/web/tests/actions/temporary.test.ts)

## Overview

`TemporaryGroupClient` runs a browser-only pickleball session stored in `localStorage` under `pickleball-temporary-group-v1`:

1. **Setup:** Enter an optional session name, one player name per line, number of courts, and per-court player counts (2, 3, or 4).
2. **Play:** Generates fair rounds using `generateRound` from `src/lib/matchmaking/generate-round`, tracks scores locally, and guards against accidentally navigating away with an exit confirmation dialog.
3. **Save (optional):** Signed-in users can persist the session to a new group or map its players onto an existing organized group via `saveTemporaryGroupAction`.

## Props

```ts
export interface TemporaryGroupClientProps {
  readonly accountId: string | null;
  readonly userGroups?: readonly {
    readonly id: string;
    readonly name: string;
    readonly players?: readonly { readonly id: string; readonly name: string }[];
  }[];
  readonly initialStoredData?: TemporaryStoredData;
}
```

## Notes

- Because the `/temporary` route is removed, auth return links inside `TemporaryGroupClient` that point to `/temporary?save=1` will 404 unless the route is restored before rendering the component.
- To restore the route, recreate `src/app/temporary/page.tsx` (loading `accountId` and organized `userGroups` to pass into `<TemporaryGroupClient />`), add `src/app/temporary/loading.tsx` (and register it in `tests/components/loading-skeletons.test.tsx`), and re-add an entry link on the desired page.
