import "server-only";

import { defaultDependencies } from "@/app/actions/action-context";
import { can, type GroupAccess } from "@/lib/auth/group-access";
import type { MatchPlayerRecord, PlayerRecord, SessionRecord } from "@/lib/domain/types";
import { canViewGroupPlayerDetails } from "@/lib/players/roster-helpers";

/** What the signed-in player is to this session, so the app shows the controls they may use. */
export interface ApiSessionViewer {
  readonly playerId: string | null;
  readonly isHost: boolean;
  readonly isOrganizer: boolean;
  readonly isMember: boolean;
  /** May log, edit or delete games once the session has ended. */
  readonly canRevise: boolean;
}

export async function readSessionViewer(
  access: GroupAccess,
  session: SessionRecord,
  players: readonly PlayerRecord[],
): Promise<ApiSessionViewer> {
  const [isHost, isOrganizer, isMember, revision] = await Promise.all([
    access.isHost(),
    access.isOrganizer(),
    access.isMember(),
    can(access, "revise_completed_session", { endedAt: session.endedAt, now: defaultDependencies.now() }),
  ]);
  return {
    playerId: players.find((player) => player.accountId && player.accountId === access.accountId)?.id ?? null,
    isHost,
    isOrganizer,
    isMember,
    canRevise: revision.allowed,
  };
}

/**
 * Removes the ratings a player keeps private before they leave the server, from the roster and
 * from each game's rating change. A hidden rating is sent as null.
 */
export function privateRatingFilter(players: readonly PlayerRecord[], viewerAccountId: string | null, isMember: boolean) {
  const hidden = new Set(
    players.filter((player) => !canViewGroupPlayerDetails(player, viewerAccountId, isMember)).map((player) => player.id),
  );
  return {
    players: players.map((player) =>
      hidden.has(player.id) ? { ...player, rating: null, initialRating: null } : player),
    matchPlayers: (matchPlayers: readonly MatchPlayerRecord[]): MatchPlayerRecord[] =>
      matchPlayers.map((entry) =>
        hidden.has(entry.playerId) ? { ...entry, ratingBefore: null, ratingAfter: null } : entry),
  };
}
