# Push alerts: PWA and mobile

Compared in a browser build on 2027-01-02, with `scripts/parity/screens/31-push.mjs`. The phone's permission answer, its push token and the tapped alert were stand-ins; the settings were read from and saved to the server. **No alert has been received on a real phone.** See [mobile-push-alerts.md](../mobile-push-alerts.md) for what that needs.

| State | Compared | Differences left |
| :--- | :--- | :--- |
| [Settings, off](images/push-settings-off.png) | Device card, helper text | The PWA's settings are a dialog, mobile's a sheet |
| [Settings, on](images/push-settings-on.png) | Colors, switches, saved values | Status text is gray on mobile, green on the PWA |
| [Settings, blocked](images/push-settings-blocked.png) | Warning | Names the phone's Settings; tapping the switch opens them |
| [Group, off](images/push-group-off.png) | Notice, bell tile, button | None |
| [Group, on](images/push-group-on.png) | Saved values, switches, "Use default" link, where the settings come from | No green dot before "On for this device" |
| [Poll, off](images/push-poll-off.png) | Notice, button | None in the sheet |
| [Poll, on](images/push-poll-on.png) | Saved values, source, Reset | No green status dot |
| [Tapped alert](images/push-tap.png) | The alert opens its poll | The poll page's own look is separate work |

The group sheet's look belongs to the group dashboard work, so only its switches' logic changed here.

The PWA also says how many other devices have alerts on. Mobile doesn't.

Also checked in the browser build: opening the app registers nothing until alerts are turned on, the next start registers again, logging out removes the phone, and an alert tapped while signed out opens its poll after signing in.

![Settings, on](images/push-settings-on.png)
![Poll, on](images/push-poll-on.png)
