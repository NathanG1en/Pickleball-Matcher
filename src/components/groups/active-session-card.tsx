import Link from "next/link";
import { EndSessionNowButton } from "@/components/groups/end-session-now-button";
import type { GameFields, SessionRecord } from "@/lib/domain/types";
import { teamNames, type DashboardMatchPlayer } from "@/lib/groups/dashboard-view";
import { getFirstServingTeam } from "@/lib/rounds/first-serve";

/**
 * The dashboard's card for the session running now (#291): open play with its latest game, or a
 * round-based session with its current matchups.
 */
export function ActiveSessionCard({
  groupId,
  session,
  matches,
  matchPlayers,
  playerNames,
  viewerPlayerId,
  isOrganizer,
}: {
  groupId: string;
  session: SessionRecord;
  matches: readonly GameFields[];
  matchPlayers: readonly DashboardMatchPlayer[];
  playerNames: Readonly<Record<string, string>>;
  viewerPlayerId: string | null;
  isOrganizer: boolean;
}) {
  const isOpenPlay = session.type === "open_play";
  return (
    <section
      data-testid="active-session-card"
      className="relative bg-accent-soft border-2 border-black rounded-2xl px-4 py-3.5 text-black shadow-[3px_3px_0px_0px_#000] cursor-pointer hover:-translate-x-0.5 hover:-translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity]"
    >
      <Link
        href={`/g/${groupId}/sessions/${session.id}`}
        data-testid="active-session-overlay-link"
        className="absolute inset-0 z-10 rounded-2xl"
        aria-label={isOpenPlay ? "View Open Play" : "View Live Session"}
      />
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="inline-block h-3 w-3 rounded-full bg-green-600 border-[1.5px] border-black ring-2 ring-green-600/30 motion-safe:animate-pulse shrink-0"
            aria-hidden="true"
          />
          <h2 className="font-display text-lg sm:text-xl font-black uppercase tracking-tight text-black leading-none truncate">
            {session.name || (isOpenPlay ? "Open Play" : "Live Session")}
          </h2>
          {!isOpenPlay && session.currentRoundNumber > 0 && (
            <span className="text-xs font-bold text-black/60 whitespace-nowrap shrink-0">
              · R{session.currentRoundNumber}
            </span>
          )}
        </div>
        <ActiveSessionActions
          groupId={groupId}
          sessionId={session.id}
          sessionType={session.type}
          sessionVersion={session.version}
          isOrganizer={isOrganizer}
          gamesInProgress={isOpenPlay ? undefined : matches.filter((m) => m.status === "pending").length}
        />
      </div>

      {isOpenPlay ? (
        <LatestOpenPlayGame matches={matches} matchPlayers={matchPlayers} playerNames={playerNames} />
      ) : (
        matches.length > 0 && (
          <CurrentMatchups
            matches={matches}
            matchPlayers={matchPlayers}
            playerNames={playerNames}
            viewerPlayerId={viewerPlayerId}
          />
        )
      )}
    </section>
  );
}

function LatestOpenPlayGame({
  matches,
  matchPlayers,
  playerNames,
}: {
  matches: readonly GameFields[];
  matchPlayers: readonly DashboardMatchPlayer[];
  playerNames: Readonly<Record<string, string>>;
}) {
  const latestGame = matches.filter((m) => m.status === "completed").at(-1);
  if (!latestGame) return null;
  return (
    <div
      data-testid="open-play-latest-game"
      className="relative z-20 pointer-events-none mt-3 pt-2.5 border-t border-black/15 flex items-baseline justify-between gap-3 text-xs"
    >
      <p className="min-w-0 flex-1 text-black leading-snug break-words">
        <span className="font-semibold text-black/60 mr-1.5">Last:</span>
        <span className="font-semibold text-black">
          {teamNames(matchPlayers, latestGame.id, 1, playerNames).join(" & ")} <span className="font-medium text-black/50">vs</span> {teamNames(matchPlayers, latestGame.id, 2, playerNames).join(" & ")}
        </span>
      </p>
      <span className="shrink-0 whitespace-nowrap font-mono font-black tabular-nums text-xs text-black">
        {latestGame.team1Score}–{latestGame.team2Score}
      </span>
    </div>
  );
}

function CurrentMatchups({
  matches,
  matchPlayers,
  playerNames,
  viewerPlayerId,
}: {
  matches: readonly GameFields[];
  matchPlayers: readonly DashboardMatchPlayer[];
  playerNames: Readonly<Record<string, string>>;
  viewerPlayerId: string | null;
}) {
  const isViewerIn = (matchId: string) =>
    Boolean(viewerPlayerId && matchPlayers.some((mp) => mp.matchId === matchId && mp.playerId === viewerPlayerId));
  return (
    <div
      data-testid="current-matchups"
      className="relative z-20 pointer-events-none mt-3 pt-2.5 border-t border-black/15 space-y-1.5"
    >
      {[...matches]
        .sort((a, b) => Number(isViewerIn(b.id)) - Number(isViewerIn(a.id)) || a.courtNumber - b.courtNumber)
        .map((m) => {
          const isViewerMatch = isViewerIn(m.id);
          const firstServingTeam =
            m.status !== "completed" && m.status !== "cancelled"
              ? getFirstServingTeam(m.id)
              : null;
          return (
            <div
              key={m.id}
              data-viewer-match={isViewerMatch ? "true" : undefined}
              className="flex items-baseline justify-between gap-3 text-xs"
            >
              <p className="min-w-0 flex-1 text-black leading-snug break-words">
                <span className="font-semibold text-black/60 mr-1.5">Court {m.courtNumber}:</span>
                {isViewerMatch && (
                  <span className="inline-block rounded bg-black px-1 py-0 text-[11px] font-bold text-accent-soft mr-1.5 align-baseline">
                    You&apos;re here
                  </span>
                )}
                <MatchupTeam
                  names={teamNames(matchPlayers, m.id, 1, playerNames)}
                  servesFirst={firstServingTeam === 1}
                  serverTestId={`court-${m.courtNumber}-team-1-server`}
                />
                <span className="font-medium text-black/50 mx-1">vs</span>
                <MatchupTeam
                  names={teamNames(matchPlayers, m.id, 2, playerNames)}
                  servesFirst={firstServingTeam === 2}
                  serverTestId={`court-${m.courtNumber}-team-2-server`}
                />
              </p>
              {m.status === "completed" && (
                <span className="shrink-0 whitespace-nowrap font-mono font-black tabular-nums text-xs text-black">
                  {m.team1Score}–{m.team2Score}
                </span>
              )}
            </div>
          );
        })}
    </div>
  );
}

function MatchupTeam({ names, servesFirst, serverTestId }: { names: readonly string[]; servesFirst: boolean; serverTestId: string }) {
  return (
    <span
      data-serving-first={servesFirst ? "true" : undefined}
      className={
        servesFirst
          ? "inline rounded bg-white/80 border border-black/20 px-1.5 py-0.5 font-black text-black"
          : "font-semibold text-black"
      }
    >
      {names.join(" & ")}
      {servesFirst && (
        <span
          data-testid={serverTestId}
          className="ml-1 text-[10px] font-black uppercase tracking-wide text-black/65"
        >
          · Serves
        </span>
      )}
    </span>
  );
}

function ActiveSessionActions({
  groupId,
  sessionId,
  sessionType,
  sessionVersion,
  isOrganizer,
  gamesInProgress,
}: {
  groupId: string;
  sessionId: string;
  sessionType?: "regular" | "open_play" | "standard" | "draft";
  sessionVersion: number;
  isOrganizer: boolean;
  gamesInProgress?: number;
}) {
  return (
    <div className="relative z-20 flex items-center gap-2 shrink-0">
      {isOrganizer && (
        <EndSessionNowButton
          groupId={groupId}
          sessionId={sessionId}
          sessionType={sessionType}
          sessionVersion={sessionVersion}
          gamesInProgress={gamesInProgress}
          compact
        />
      )}
      <Link
        href={`/g/${groupId}/sessions/${sessionId}`}
        className="inline-flex items-center justify-center shrink-0 h-9 px-3.5 rounded-xl bg-black hover:bg-neutral-900 text-white text-sm font-bold active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] whitespace-nowrap"
      >
        View →
      </Link>
    </div>
  );
}
