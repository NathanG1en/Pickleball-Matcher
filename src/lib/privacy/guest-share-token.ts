import type { PlayerRecord } from "@/lib/domain/types";

/**
 * A guest's share token is enough to claim the guest's profile and history, so only hosts and
 * organizers may receive it. `listPlayers` leaves it out unless asked; a page that asks must
 * pass the roster through here for everyone else.
 */
export function withoutGuestShareTokens(players: readonly PlayerRecord[]): PlayerRecord[] {
  return players.map((player) => {
    if (player.guestShareToken === undefined) return player;
    const { guestShareToken: _omitted, ...rest } = player;
    void _omitted;
    return rest;
  });
}
