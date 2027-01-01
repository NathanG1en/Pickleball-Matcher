import React from "react";
import { redirect } from "next/navigation";

import {
  getActionRepository,
} from "@/app/actions/action-context";
import { can, getGroupAccess } from "@/app/actions/group-access";
import { TournamentBracketManager } from "@/components/tournaments/tournament-bracket-manager";
import { TeamTournamentManager } from "@/components/tournaments/team-tournament-manager";

export default async function TournamentDetailPage({
  params,
}: {
  params: Promise<{ groupId: string; tournamentId: string }>;
}) {
  const { groupId, tournamentId } = await params;
  const repository = getActionRepository();

  const [group, tournament, players] = await Promise.all([
    repository.getGroup(groupId),
    repository.getTournament(tournamentId),
    repository.listPlayers(groupId, { includeInactive: true }),
  ]);

  if (!group || !tournament || tournament.groupId !== groupId) {
    redirect(`/g/${groupId}`);
  }

  // Private groups show tournaments only to their own people, as on the roster page (#226).
  const access = await getGroupAccess(groupId, { group, roster: players });
  const isOrganizer = (await can(access, "organize")).allowed;
  if (!group.isPublic && !isOrganizer && !(await access.isMember())) {
    if (!access.accountId) {
      redirect(`/player-login?next=${encodeURIComponent(`/g/${groupId}/tournaments/${tournamentId}`)}`);
    }
    redirect("/players");
  }

  return (
    <main className="min-h-dvh p-4 sm:p-6 max-w-4xl mx-auto space-y-6 text-black">
      {tournament.format === "team_dual" ? (
        <TeamTournamentManager
          initialTournament={tournament}
          isOrganizer={isOrganizer}
          players={players}
        />
      ) : (
        <TournamentBracketManager
          initialTournament={tournament}
          isOrganizer={isOrganizer}
        />
      )}
    </main>
  );
}

