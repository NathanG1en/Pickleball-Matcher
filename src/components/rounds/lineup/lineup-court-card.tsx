"use client";

import { AlertTriangleIcon, ZapIcon } from "@/components/ui/icons";
import { CourtSide, PickleballCourt } from "@/components/rounds/court/pickleball-court";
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
      className={`court-card bg-surface border-2 border-black rounded-2xl p-2 sm:p-3 text-black transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
        isUnbalanced ? "ring-4 ring-danger" : ""
      }`}
    >
      <div className="mb-2 flex items-center justify-between gap-2 px-1.5 pt-1">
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

      <PickleballCourt>
        <LineupTeamSide court={court} team={1} label={soloLabels ? "Player 1" : "Team 1"} servesFirst={firstServingTeam === 1} {...rest} />
        <LineupTeamSide court={court} team={2} label={soloLabels ? "Player 2" : "Team 2"} servesFirst={firstServingTeam === 2} {...rest} />
      </PickleballCourt>

      <ViewerPartnerBadge
        court={court}
        currentViewerPlayerId={rest.currentViewerPlayerId}
        partnerSynergy={rest.partnerSynergy}
        playerAccounts={rest.playerAccounts}
      />
    </div>
  );
}

/** One team's half of the court: a drop zone holding its players, with an open box while editing. */
function LineupTeamSide({
  court,
  team,
  label,
  servesFirst,
  nameFor,
  editor,
  interaction,
}: Pick<LineupCourtCardProps, "court" | "nameFor" | "editor" | "interaction"> & {
  team: 1 | 2;
  label: string;
  servesFirst: boolean;
}) {
  const players = team === 1 ? court.team1 : court.team2;
  const zoneId = `court-${court.courtNumber}-t${team}`;
  const boxes = players.map((pId) => (
    <LineupPlayerChip key={pId} playerId={pId} name={nameFor(pId)} variant="team" interaction={interaction} />
  ));
  if (interaction.isUnlocked && players.length < 2) {
    boxes.push(<AddPartnerSlot key="open-slot" courtNumber={court.courtNumber} team={team} interaction={interaction} />);
  } else if (players.length === 0) {
    boxes.push(<span key="empty" className="text-xs font-bold italic text-white">Empty team slot</span>);
  }

  return (
    <CourtSide
      side={team === 1 ? "left" : "right"}
      aria-label={`Court ${court.courtNumber} ${label}`}
      className={interaction.activeDropZone === zoneId ? "outline-4 -outline-offset-4 outline-accent" : ""}
      servesFirst={servesFirst}
      serverTestId={`proposed-court-${court.courtNumber}-team-${team}-server`}
      boxes={boxes}
      kitchen={<span className="text-center font-display text-sm font-black uppercase leading-none text-black @xl:text-2xl">{label}</span>}
      {...interaction.dropZoneHandlers(zoneId, (draggedId) => {
        if (players.length < 2 && !players.includes(draggedId)) {
          editor.moveToTeam(draggedId, court.courtNumber, team);
        } else if (players.length > 0) {
          editor.swap(draggedId, players[0]);
        }
      })}
    />
  );
}

/**
 * On the viewer's own doubles team: their synergy with their partner, or why there is none yet
 * (a guest partner, or a pair with no games together).
 */
function ViewerPartnerBadge({
  court,
  currentViewerPlayerId,
  partnerSynergy,
  playerAccounts,
}: {
  court: LineupCourt;
  currentViewerPlayerId: string | null;
  partnerSynergy: TeamSynergyInfo | null | undefined;
  playerAccounts?: Record<string, string | null>;
}) {
  if (!currentViewerPlayerId) return null;
  const onLeft = court.team1.includes(currentViewerPlayerId);
  const players = onLeft ? court.team1 : court.team2;
  if (!players.includes(currentViewerPlayerId) || players.length !== 2) return null;
  // Under the viewer's own half of the court.
  const placement = `mt-1 flex px-1.5 ${onLeft ? "justify-start" : "justify-end"}`;
  if (partnerSynergy && partnerSynergy.score !== undefined) {
    const score = partnerSynergy.score;
    const badgeStyle =
      score > 0
        ? "bg-emerald-100 text-emerald-950"
        : score < 0
        ? "bg-amber-100 text-amber-900"
        : "bg-neutral-100 text-neutral-800";
    return (
      <div className={placement}>
        <span className={`inline-flex items-center gap-1 rounded-full border border-black ${badgeStyle} px-2 py-0.5 text-xs font-bold `}>
          <ZapIcon className="h-3 w-3 shrink-0" />
          <span>{score > 0 ? `+${score}%` : `${score}%`} Synergy</span>
        </span>
      </div>
    );
  }
  const partnerId = players.find((id) => id !== currentViewerPlayerId)!;
  if (playerAccounts && playerAccounts[partnerId] === null) {
    return (
      <div className={placement}>
        <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-900" title="Synergy cannot be calculated for guest players">
          <AlertTriangleIcon className="h-3 w-3 shrink-0" />
          <span>Guest Partner</span>
        </span>
      </div>
    );
  }
  return (
    <div className={placement}>
      <span className="inline-flex items-center gap-1 rounded-full border border-neutral-300 bg-white px-2 py-0.5 text-xs font-bold text-neutral-600" title="Chemistry unlocks after your first match together">
        New Duo
      </span>
    </div>
  );
}
