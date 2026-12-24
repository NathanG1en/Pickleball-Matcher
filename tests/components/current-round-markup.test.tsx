import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { CurrentRoundView, type CurrentRoundViewProps } from "@/components/rounds/current-round";

/**
 * The current round view's rendered markup in each state the server can render, pinned before
 * the component is broken up (#291). Splitting it into a lineup hook and presentational pieces
 * must leave every one of these byte-identical.
 */

const playerNames = {
  p1: "Alice", p2: "Bob", p3: "Charlie", p4: "Dave", p5: "Erin", p6: "Frank", p7: "Grace", p8: "Hank", p9: "Ivy",
};
const playerAccounts = { p1: "acc1", p2: "acc2", p3: "acc3", p4: null, p5: "acc5", p6: "acc6", p7: "acc7", p8: "acc8", p9: null };
const courts: CurrentRoundViewProps["courts"] = [
  { courtNumber: 1, team1: ["p1", "p2"], team2: ["p3", "p4"] },
  { courtNumber: 2, team1: ["p5"], team2: ["p6"] },
  { courtNumber: 3, team1: ["p7", "p8"], team2: ["p9"] },
];

function render(overrides: Partial<CurrentRoundViewProps> = {}) {
  return renderToStaticMarkup(
    <CurrentRoundView
      round={{ id: "r_7", roundNumber: 3, status: "proposed", seed: 7 }}
      courts={courts}
      sittingPlayerIds={[]}
      playerNames={playerNames}
      onRegenerate={() => {}}
      onStartRound={() => {}}
      {...overrides}
    />,
  );
}

describe("CurrentRoundView markup (#291)", () => {
  const states: Record<string, Partial<CurrentRoundViewProps>> = {
    "proposed, organizer with reshuffle": {},
    "proposed, organizer with add game and varied variety": { onAddGame: () => {}, matchmakingVariety: 0.5 },
    "proposed, regenerating": { isGeneratingRound: true },
    "proposed, pending": { isPending: true, matchmakingVariety: 1 },
    "proposed, no reshuffle": { canRegenerate: false },
    "proposed, viewer who cannot manage": { canManage: false, currentViewerPlayerId: "p1" },
    "proposed, sitting players and play counts": {
      courts: courts.slice(0, 1),
      sittingPlayerIds: ["p5", "p6"],
      playCountRows: [
        { playerId: "p1", played: 2, sat: 0 },
        { playerId: "p5", played: 1, sat: 1 },
      ],
      currentViewerPlayerId: "p5",
    },
    "proposed, no first server": { showFirstServer: false },
    "proposed, empty and unbalanced courts": {
      courts: [
        { courtNumber: 1, team1: [], team2: [] },
        { courtNumber: 2, team1: ["p1", "p2"], team2: ["p3", "p4", "p5"] },
        { courtNumber: 3, team1: ["p6"], team2: [] },
      ],
    },
    "started, viewer with partner synergy": {
      round: { id: "r_7", roundNumber: 3, status: "started", seed: 7 },
      currentViewerPlayerId: "p1",
      playerAccounts,
      pairSynergies: { '["acc1","acc2"]': { score: 12, matchesPlayed: 4 } },
      onEnterResults: () => {},
    },
    "started, viewer with negative synergy on team 2": {
      round: { id: "r_7", roundNumber: 3, status: "started", seed: 7 },
      courts: [{ courtNumber: 1, team1: ["p3", "p4"], team2: ["p1", "p2"] }],
      currentViewerPlayerId: "p2",
      playerAccounts,
      pairSynergies: { '["acc1","acc2"]': { score: -8, matchesPlayed: 4 } },
    },
    "started, viewer with zero synergy": {
      round: { id: "r_7", roundNumber: 3, status: "started", seed: 7 },
      currentViewerPlayerId: "p1",
      playerAccounts,
      pairSynergies: { '["acc1","acc2"]': { score: 0, matchesPlayed: 4 } },
    },
    "started, viewer with a guest partner": {
      round: { id: "r_7", roundNumber: 3, status: "started", seed: 7 },
      courts: [{ courtNumber: 1, team1: ["p1", "p4"], team2: ["p2", "p3"] }, { courtNumber: 2, team1: ["p5", "p6"], team2: ["p7", "p9"] }],
      currentViewerPlayerId: "p1",
      playerAccounts,
    },
    "started, viewer with a guest partner on team 2": {
      round: { id: "r_7", roundNumber: 3, status: "started", seed: 7 },
      courts: [{ courtNumber: 1, team1: ["p2", "p3"], team2: ["p1", "p4"] }],
      currentViewerPlayerId: "p1",
      playerAccounts,
    },
    "started, viewer in a new duo": {
      round: { id: "r_7", roundNumber: 3, status: "started", seed: 7 },
      courts: [{ courtNumber: 1, team1: ["p1", "p2"], team2: ["p5", "p6"] }],
      currentViewerPlayerId: "p6",
      playerAccounts,
    },
    "started, viewer in a new duo without accounts": {
      round: { id: "r_7", roundNumber: 3, status: "started", seed: 7 },
      currentViewerPlayerId: "p1",
    },
    "completed, cannot manage": {
      round: { id: "r_7", roundNumber: 3, status: "completed", seed: 7 },
      canManage: false,
    },
    "completed, organizer": {
      round: { id: "r_7", roundNumber: 3, status: "completed", seed: 7 },
    },
  };

  for (const [name, overrides] of Object.entries(states)) {
    it(name, () => {
      expect(render(overrides)).toMatchSnapshot();
    });
  }
});
