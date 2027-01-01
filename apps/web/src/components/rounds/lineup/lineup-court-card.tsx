"use client";

import { AlertTriangleIcon, ZapIcon } from "@/components/ui/icons";
import { getFirstServingTeam } from "@/lib/rounds/first-serve";
import type { LineupCourt } from "@/lib/rounds/lineup-editing";
import type { TeamSynergyInfo } from "@/lib/synergy/lineup";
import { AddPartnerSlot, LineupPlayerChip } from "./lineup-player-chip";
import type { LineupEditor } from "./use-lineup-editor";
import type { LineupInteraction } from "./use-lineup-interaction";

export interface LineupCourtCardProps {
  readonly court: LineupCourt;
  readonly roundId: string;
  readonly showFirstServer: boolean;
  readonly currentViewerPlayerId: string | null;
  /** The viewer's own team's synergy, shown only on the viewer's team. */
  readonly partnerSynergy: TeamSynergyInfo | null | undefined;
  readonly playerAccounts?: Record<string, string | null>;
  readonly nameFor: (playerId: string) => string;
  readonly editor: LineupEditor;
  readonly interaction: LineupInteraction;
}

/** One court of the proposed or running round, with its two teams as drop zones. */
export function LineupCourtCard({ court, roundId, showFirstServer, ...rest }: LineupCourtCardProps) {
  const totalPlayers = court.team1.length + court.team2.length;
  const isSingles = court.team1.length === 1 && court.team2.length === 1;
  const isTeamVsOne = totalPlayers === 3;
  const isUnbalanced = totalPlayers > 0 && !isSingles && totalPlayers !== 4 && !isTeamVsOne;
  const isEmpty = totalPlayers === 0;
  const firstServingTeam =
    showFirstServer && court.team1.length > 0 && court.team2.length > 0
      ? getFirstServingTeam(`${roundId}:${court.courtNumber}`)
      : null;
  const soloLabels = court.team1.length <= 1 && court.team2.length <= 1;

  return (
    <div
      className={`court-card bg-surface border-2 border-black rounded-2xl p-4 sm:p-5 text-black transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
        isUnbalanced ? "ring-4 ring-danger" : ""
      }`}
    >
      <div className="flex items-center justify-between mb-3 pb-2.5 border-b border-divider">
        <span className="font-display text-xl sm:text-2xl font-black uppercase text-black">
          Court {court.courtNumber}
        </span>
        {(isUnbalanced || isEmpty) && (
          <span
            className={`inline-block px-2.5 py-0.5 rounded-lg text-xs font-bold text-black border-[1.5px] border-black ${
              isUnbalanced ? "bg-danger" : "bg-neutral-200"
            }`}
          >
            {isUnbalanced
              ? `Unbalanced (${court.team1.length} vs ${court.team2.length})`
              : "Inactive Court"}
          </span>
        )}
      </div>

      <div className="space-y-2.5">
        <LineupTeamZone court={court} team={1} label={soloLabels ? "Player 1" : "Team 1"} servesFirst={firstServingTeam === 1} {...rest} />

        <div className="text-center font-bold text-xs uppercase tracking-widest text-neutral-500 my-0.5">
          VS
        </div>

        <LineupTeamZone court={court} team={2} label={soloLabels ? "Player 2" : "Team 2"} servesFirst={firstServingTeam === 2} {...rest} />
      </div>
    </div>
  );
}

const TEAM_STYLES = {
  1: { base: "bg-team-1", dropping: "bg-sky-200 ring-2 ring-black" },
  2: { base: "bg-team-2", dropping: "bg-yellow-200 ring-2 ring-black" },
} as const;

function LineupTeamZone({
  court,
  team,
  label,
  servesFirst,
  currentViewerPlayerId,
  partnerSynergy,
  playerAccounts,
  nameFor,
  editor,
  interaction,
}: Omit<LineupCourtCardProps, "roundId" | "showFirstServer"> & {
  team: 1 | 2;
  label: string;
  servesFirst: boolean;
}) {
  const players = team === 1 ? court.team1 : court.team2;
  const zoneId = `court-${court.courtNumber}-t${team}`;
  const { isUnlocked } = interaction;
  const style = TEAM_STYLES[team];

  return (
    <div
      className={`p-3 ${style.base} rounded-xl transition-colors ${
        interaction.activeDropZone === zoneId
          ? style.dropping
          : servesFirst
          ? "ring-1 ring-black"
          : ""
      }`}
      {...interaction.dropZoneHandlers(zoneId, (draggedId) => {
        if (players.length < 2 && !players.includes(draggedId)) {
          editor.moveToTeam(draggedId, court.courtNumber, team);
        } else if (players.length > 0) {
          editor.swap(draggedId, players[0]);
        }
      })}
    >
      <div className="flex items-center justify-between gap-1.5 mb-2">
        <span className="text-xs font-bold uppercase tracking-wider text-neutral-700 block">
          {label}
        </span>
        {servesFirst && (
          <span
            data-testid={`proposed-court-${court.courtNumber}-team-${team}-server`}
            className="mr-auto rounded-full border border-black/30 bg-white px-2 py-0.5 text-[11px] font-bold text-black"
          >
            Serves first
          </span>
        )}
        <ViewerPartnerBadge
          players={players}
          currentViewerPlayerId={currentViewerPlayerId}
          partnerSynergy={partnerSynergy}
          playerAccounts={playerAccounts}
        />

        {isUnlocked && players.length > 0 && (
          <span className="text-xs font-bold text-neutral-600">
            {isUnlocked ? "Drag / Tap to swap" : ""}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {players.map((pId) => (
          <LineupPlayerChip key={pId} playerId={pId} name={nameFor(pId)} variant="team" interaction={interaction} />
        ))}

        {/* Open partner slot if team has only 1 player */}
        {isUnlocked && players.length < 2 && <AddPartnerSlot courtNumber={court.courtNumber} team={team} interaction={interaction} />}

        {players.length === 0 && (
          <span className="text-xs font-bold text-neutral-600 italic py-1">
            Empty team slot
          </span>
        )}
      </div>
    </div>
  );
}

/**
 * On the viewer's own doubles team: their synergy with their partner, or why there is none yet
 * (a guest partner, or a pair with no games together).
 */
function ViewerPartnerBadge({
  players,
  currentViewerPlayerId,
  partnerSynergy,
  playerAccounts,
}: {
  players: readonly string[];
  currentViewerPlayerId: string | null;
  partnerSynergy: TeamSynergyInfo | null | undefined;
  playerAccounts?: Record<string, string | null>;
}) {
  if (!currentViewerPlayerId || !players.includes(currentViewerPlayerId) || players.length !== 2) return null;
  if (partnerSynergy && partnerSynergy.score !== undefined) {
    const score = partnerSynergy.score;
    const badgeStyle =
      score > 0
        ? "bg-emerald-100 text-emerald-950"
        : score < 0
        ? "bg-amber-100 text-amber-900"
        : "bg-neutral-100 text-neutral-800";
    return (
      <span className={`inline-flex items-center gap-1 rounded-full border border-black ${badgeStyle} px-2 py-0.5 text-xs font-bold `}>
        <ZapIcon className="h-3 w-3 shrink-0" />
        <span>{score > 0 ? `+${score}%` : `${score}%`} Synergy</span>
      </span>
    );
  }
  const partnerId = players.find((id) => id !== currentViewerPlayerId)!;
  if (playerAccounts && playerAccounts[partnerId] === null) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900" title="Synergy cannot be calculated for guest players">
        <AlertTriangleIcon className="h-3 w-3 shrink-0" />
        <span>Guest Partner</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 bg-white px-2 py-0.5 text-xs font-bold text-neutral-600" title="Chemistry unlocks after your first match together">
      New Duo
    </span>
  );
}
