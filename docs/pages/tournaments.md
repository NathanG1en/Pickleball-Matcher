# Tournament pages

## Create a division tournament — `/g/[groupId]/tournaments/new`

Organizers choose a format first in step 1 (**Choose Tournament Format**, no subtitle or decorative pills/lists) between two compact cards — **Division Brackets** (“Single-elimination brackets for Men's, Women's, and Mixed.”) and **Team Tournament** (“Auto-balanced team-vs-team play with locked doubles pairs.”) — then build the tournament in step 2.

- **Tournament details:** a name, which defaults to "<Group> Championship".
- **Select divisions:** Men's Singles, Women's Singles, Men's Doubles, Women's Doubles and Mixed Doubles.
  - Nothing is selected to start with; the organizer ticks the brackets they want to run. **Select All** ticks only divisions that have enough players, and **Clear** unticks everything.
  - Each division shows how many entrants it would have from the selected players.
  - Gendered divisions only ever include players of that gender. Mixed Doubles only pairs one man with one woman; anyone left over is not entered. Players with no gender set are left out of all three until a gender is set for them.
  - A division with fewer than 2 entrants is greyed out with a dashed border, says "Needs 2+ eligible players", and can't be ticked.
- **Players:** every active roster player is selected by default. Each player shows their gender. Organizers can untick players or add a guest with a gender; other players' genders are set from the roster.
- **Create Tournament:**
  - The form blocks creating with no divisions or fewer than 2 players.
  - If a ticked division drops below 2 entrants because players were unticked, the form names that division and suggests setting player genders on the roster or removing the division.
  - The server checks the same rule.

## Tournament bracket — `/g/[groupId]/tournaments/[tournamentId]`

A public group's tournaments are open to anyone with the link. In a private group only its organizers and active members (accounts or guests on this device) can open them: signed-out visitors go to sign-in and return afterwards, and other players go to `/players`. On mobile, scrolling past the tournament header (or step 2 of `/tournaments/new`) reveals a slim contextual top bar with a compact Back button, tournament title (tap to scroll to top), and a status/step pill.

Each match card shows its state:
- **Done:** a winner is recorded.
- **Skipped:** a bye.
- **In Play:** both sides are known and there's no result yet.
- **Waiting:** one or both sides are still to be decided by earlier matches. Undecided sides read "TBD".

Once the final is scored, a banner names the champion with a small drawing of their line running through the bracket to the trophy. It plays once per browser session and replays on tap.

## Team tournaments — `/g/[groupId]/tournaments/new` & `/g/[groupId]/tournaments/[tournamentId]`

When the organizer picks **Team Tournament** in step 1 of `/g/[groupId]/tournaments/new`:
- Organizers split selected roster players (or newly added guests) into two named teams (e.g. Team A vs. Team B), lock doubles pairs, and auto-balance or manually move players between teams.
- On `/g/[groupId]/tournaments/[tournamentId]`, the page renders the team scoreboard (live totals for each team), a list of logged head-to-head lines (doubles or singles matchups between the two squads), and organizer controls to add lines, edit scores, rename the tournament, mark it finished, or delete it.

Both routes are also available in the Expo mobile app (`apps/mobile/app/g/[groupId]/tournaments/new.tsx` and `[tournamentId].tsx`) via `/api/v1/groups/[groupId]/tournaments/*` with parity across division brackets, team tournaments, and member read-only views.


