"use client";

import React from "react";
import type { StartedRoundRecord } from "@/lib/domain/types";
import { toTitleCase } from "@/lib/utils/format-name";

export interface PastRoundsSectionProps {
  readonly rounds: readonly StartedRoundRecord[];
  readonly playerNames: Readonly<Record<string, string>>;
  /** One match card in a past round. */
  readonly renderMatch: (round: StartedRoundRecord, match: StartedRoundRecord["matches"][number]) => React.ReactNode;
}

/** The completed rounds of a live session, newest last, each with who sat out and its match cards. */
export function PastRoundsSection({ rounds, playerNames, renderMatch }: PastRoundsSectionProps) {
  const pastRounds = rounds.filter((r) => r.round.status === "completed");
  if (pastRounds.length === 0) return null;

  return (
      <section aria-label="Past Rounds" className="space-y-4">
        <div className="flex items-center gap-2.5">
          <span
            className="inline-block w-1.5 h-6 rounded-full bg-accent border border-black shrink-0"
            aria-hidden="true"
          />
          <h2 className="font-display text-2xl font-black uppercase tracking-tight text-black leading-none">
            Past Rounds
          </h2>
        </div>
        <div className="space-y-6">
          {pastRounds.map((past) => (
            <div key={past.round.id} className="space-y-3">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg bg-black text-white font-display text-sm font-black uppercase tracking-wider shrink-0">
                  Round {past.round.roundNumber}
                </span>
                <div className="h-[2px] flex-1 bg-black/20" aria-hidden="true" />
              </div>
              {(past.sits ?? []).length > 0 && (
                <p className="text-xs font-bold text-neutral-600">
                  Sitting out:{" "}
                  {(past.sits ?? [])
                    .map((s) => toTitleCase(playerNames[s.playerId] ?? s.playerId))
                    .join(", ")}
                </p>
              )}
              <div className="space-y-2.5">
                {past.matches.map((m) => renderMatch(past, m))}
              </div>
            </div>
          ))}
        </div>
      </section>
  );
}
