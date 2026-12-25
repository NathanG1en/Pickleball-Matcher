# Connect an AI app — `/connect/sign-in`, `/connect/approve`

Players can connect Claude, Gemini or ChatGPT to their account, then ask about their own stats or run a session by chat (#318). How it works and how to turn it on: [mcp-connector.md](../mcp-connector.md).

Both pages are a single centred card. They answer "not found" while the connector is off, and search engines are told to skip them. They only make sense when an AI app sends the player here. Opened any other way, they ask for Google sign-in if needed, then say the request expired.

## Connect an app (`/connect/sign-in`)
- **Not signed in with Google:** "Use your player account's email." and **Continue with Google**. The Google email must be the verified email on the player's account. A first-time player finishes their profile, then comes back here.
- **Already signed in with Google:** shows "Continuing…" and moves on by itself.
- **Expired request:** "This request expired. Go back to the app and connect again."

## Approve (`/connect/approve`)
- **Not signed in with Google:** "Use your player account's email." and **Continue with Google**, same as `/connect/sign-in`.
- **Heading:** "Connect <app name>?". Apps choose their own names, so the card also shows:
  - **Your account:** the player's username.
  - **Access goes to:** the real address that receives the access.
- **Warnings:** a red box when the address isn't one we recognize, or when the app runs on the player's own device.
- **What it can do:** see the player's groups, sessions and own rating; run sessions they're allowed to run; and send that data to the app's company.
- **Allow** (the main button) and **Deny** both go back to the app. This page shows for every new connection, even for an app approved before.

Connected apps are listed, and disconnected, in [Settings](profile.md#1-account-tab).
