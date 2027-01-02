# Offline scores and Quick Session, side by side

The PWA (left) and the mobile app (right). All pairs were **compared in a browser build** with the connection turned off in the browser, not on a phone. To take them again, see [scripts/parity](../../scripts/parity/README.md) (`--only offline-round,offline-refused`, and so on).

How it behaves for players is in [quick-session.md](../pages/quick-session.md) and [sessions.md](../pages/sessions.md#without-a-connection-in-the-mobile-app).

## Scores entered offline

The PWA has no offline queue: a score entered offline fails, and the player has to enter it again. The mobile app keeps the score and sends it later, so these pairs differ on purpose.

| State | Pair | PWA | Mobile |
| --- | --- | --- | --- |
| One score entered offline | [offline-round.png](images/offline-round.png) | "Failed to save match result." | "You're offline. 1 score waiting to send." and a **Waiting to send** pill on the court |
| Round finished offline | [offline-round-finished.png](images/offline-round-finished.png) | **Save & Start** is turned off | The round waits too. Its scores and lineup are locked until it is sent |
| Connection back | [offline-sent.png](images/offline-sent.png) | The score was typed again | Sent by itself; the court shows **Recorded** |
| Refused: someone else changed the score | [offline-refused.png](images/offline-refused.png) | "Failed to save match result." from the offline attempt | **Not saved**, with the typed score, the reason, **Discard** and **Try Again** |
| Open play game recorded offline | [offline-open-play.png](images/offline-open-play.png) | "An unexpected error occurred while submitting game." | The game waits at the top, and the form is cleared for the next one |
| Refused: the session ended meanwhile | [offline-open-play-ended.png](images/offline-open-play-ended.png) | The game stays in the form, not recorded | **Not saved**, with the typed score and the reason |

## Quick Session

**The PWA side comes from a page that isn't live.** The PWA removed `/temporary` and kept only its component ([temporary-quick-session.md](../temporary-quick-session.md)). For these captures the page was put back locally and not committed. Without it, `capture.mjs` skips the six screens marked *, and the rest still run.

| Screen | Pair | Remaining differences |
| --- | --- | --- |
| Welcome | [quick-entry-signed-out.png](images/quick-entry-signed-out.png) | The PWA no longer has the "In a rush? Start a Quick Session" link |
| Home | [quick-entry-home.png](images/quick-entry-home.png) | The PWA has no **Quick Session** card |
| Setup * | [quick-setup.png](images/quick-setup.png) | The PWA shows "Court sizes exceed the number of players." before any name is typed |
| Setup, names entered * | [quick-setup-filled.png](images/quick-setup-filled.png) | "Nobody sits out." instead of "0 player(s) sit out each round." |
| Started * | [quick-started.png](images/quick-started.png) | Mobile adds **Start Over** |
| Round * | [quick-round.png](images/quick-round.png) | Mobile tints the two teams like a normal session. The PWA is wider than a phone here, so its right side is cut off |
| Leaving * | [quick-leave.png](images/quick-leave.png) | No "Unsaved Progress" badge. Mobile says the session stays on the phone |
| Saving to a group * | [quick-save.png](images/quick-save.png) | Shorter tab names (**Existing Group**, **New Group**) and name-match notice. Completed rounds put each team on its own line. The PWA is cut off here too |

On every screen, mobile has no shadow on cards and name chips that can't be tapped.

## Limits

- Opening a session needs a connection the first time. If the app is closed and reopened offline, the player stays signed in and Quick Session works, but group and session screens can't load.
- The next round can't start until the finished one is sent, because the server makes the lineup.
- A finished round or an open play game can't be edited while it waits.
- Open play games recorded offline get the time they were sent, not the time they were played.
- Scores left by someone who signs out stay on that phone, and are sent only after the same person signs in there again.

## Not checked

- Anything on a phone: airplane mode, iOS and Android network changes, the app being closed mid-send, and the keyboard.
- `apps/mobile/.maestro/offline-quick-play.yaml` was written for this flow but hasn't been run.
- The browser build uses a stand-in for the phone's network status (`apps/mobile/web-preview/netinfo.js`).
