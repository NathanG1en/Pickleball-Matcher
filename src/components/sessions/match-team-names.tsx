import React from "react";

export interface MatchTeamPlayer {
  readonly id: string;
  readonly name: string;
}

/**
 * Renders a team's player names joined by " & ", highlighting the signed-in viewer's name.
 */
export function MatchTeamNames({
  players,
  viewerPlayerId,
  fallbackLabel = "",
}: {
  readonly players: readonly MatchTeamPlayer[];
  readonly viewerPlayerId?: string | null;
  readonly fallbackLabel?: string;
}) {
  if (players.length === 0) {
    return <>{fallbackLabel}</>;
  }

  return (
    <>
      {players.map((player, index) => {
        const isViewer = Boolean(viewerPlayerId && player.id === viewerPlayerId);
        return (
          <React.Fragment key={`${player.id}-${index}`}>
            {index > 0 && " & "}
            {isViewer ? (
              <span
                data-viewer-highlight="true"
                className="bg-[#C6F832] text-black font-black px-1.5 py-0.5 rounded-md"
              >
                {player.name}
              </span>
            ) : (
              player.name
            )}
          </React.Fragment>
        );
      })}
    </>
  );
}
