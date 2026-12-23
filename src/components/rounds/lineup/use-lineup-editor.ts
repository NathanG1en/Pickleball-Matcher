"use client";

import { useEffect, useMemo, useState } from "react";
import { clearLineupDraft, readLineupDraft, saveLineupDraft } from "@/lib/rounds/lineup-draft";
import {
  benchLineupPlayer,
  copyLineup,
  countLineupChanges,
  lineupDiffers,
  lineupErrors,
  moveLineupPlayerToTeam,
  swapLineupPlayers,
  type Lineup,
  type LineupCourt,
} from "@/lib/rounds/lineup-editing";

export interface LineupEditorOptions {
  readonly courts: readonly LineupCourt[];
  readonly sittingPlayerIds: readonly string[];
  /** Restores and saves the organizer's unsaved edits under this key, while the round is proposed. */
  readonly draft: {
    readonly key?: string;
    readonly context?: string;
    readonly enabled: boolean;
  };
}

export interface LineupEditor {
  readonly courts: readonly LineupCourt[];
  readonly sitting: readonly string[];
  readonly hasModifications: boolean;
  readonly modificationCount: number;
  readonly validationErrors: readonly string[];
  readonly isValidLineup: boolean;
  readonly swap: (idA: string, idB: string) => void;
  readonly bench: (playerId: string) => void;
  readonly moveToTeam: (playerId: string, courtNumber: number, team: 1 | 2) => void;
  readonly reset: () => void;
  /** The lineup to start: the edited courts with both teams filled, or nothing when unchanged. */
  readonly customProposal: () => { courts: LineupCourt[]; sitting: readonly string[] } | undefined;
}

/** The proposed round's lineup as the organizer edits it by hand (#291). */
export function useLineupEditor({ courts, sittingPlayerIds, draft }: LineupEditorOptions): LineupEditor {
  const { key: draftKey, context: draftContext, enabled: draftEnabled } = draft;
  const [lineup, setLineup] = useState<Lineup>(() => {
    const restored = draftEnabled && draftKey && draftContext
      ? readLineupDraft(draftKey, draftContext, { courts, sitting: sittingPlayerIds })
      : null;
    return copyLineup(restored?.courts ?? courts, restored?.sitting ?? sittingPlayerIds);
  });
  const proposal = useMemo<Lineup>(() => ({ courts, sitting: sittingPlayerIds }), [courts, sittingPlayerIds]);

  const hasModifications = useMemo(() => lineupDiffers(proposal, lineup), [proposal, lineup]);
  const modificationCount = useMemo(() => countLineupChanges(proposal, lineup), [proposal, lineup]);
  const validationErrors = useMemo(() => lineupErrors(lineup.courts), [lineup.courts]);

  useEffect(() => {
    if (!draftEnabled || !draftKey || !draftContext) return;
    if (hasModifications) saveLineupDraft(draftKey, draftContext, { courts: lineup.courts, sitting: lineup.sitting });
    else clearLineupDraft(draftKey);
  }, [draftEnabled, draftKey, draftContext, hasModifications, lineup]);

  return {
    courts: lineup.courts,
    sitting: lineup.sitting,
    hasModifications,
    modificationCount,
    validationErrors,
    isValidLineup: validationErrors.length === 0,
    swap: (idA, idB) => setLineup((prev) => swapLineupPlayers(prev, idA, idB)),
    bench: (playerId) => setLineup((prev) => benchLineupPlayer(prev, playerId)),
    moveToTeam: (playerId, courtNumber, team) => setLineup((prev) => moveLineupPlayerToTeam(prev, playerId, courtNumber, team)),
    reset: () =>
      setLineup({
        courts: courts.map((c) => ({ courtNumber: c.courtNumber, team1: [...c.team1], team2: [...c.team2] })),
        sitting: [...sittingPlayerIds],
      }),
    customProposal: () =>
      hasModifications
        ? { courts: lineup.courts.filter((c) => c.team1.length > 0 && c.team2.length > 0), sitting: lineup.sitting }
        : undefined,
  };
}
