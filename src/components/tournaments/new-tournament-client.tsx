"use client";

import React, { useState } from "react";
import { BackButton } from "@/components/ui/back-button";
import { FlowStepHeader } from "@/components/groups/flow-step-header";
import { MobileScrollHeader, MobileScrollStatusPill } from "@/components/ui/mobile-scroll-header";
import type { PlayerRecord, TournamentFormat } from "@/lib/domain/types";
import { TournamentCreationForm } from "./tournament-creation-form";
import { TeamTournamentCreationForm } from "./team-tournament-creation-form";

interface NewTournamentClientProps {
  readonly groupId: string;
  readonly groupName: string;
  readonly initialPlayers: readonly PlayerRecord[];
  readonly initialFormat?: TournamentFormat;
}

export function NewTournamentClient({
  groupId,
  groupName,
  initialPlayers,
  initialFormat,
}: NewTournamentClientProps) {
  const [selectedFormat, setSelectedFormat] = useState<TournamentFormat | null>(
    initialFormat ?? null
  );

  const handleSelectFormat = (format: TournamentFormat | null) => {
    setSelectedFormat(format);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (format) {
        url.searchParams.set("format", format);
      } else {
        url.searchParams.delete("format");
      }
      window.history.replaceState(null, "", url.toString());
    }
  };

  if (!selectedFormat) {
    return (
      <main className="min-h-dvh w-full p-4 sm:p-6 max-w-xl mx-auto space-y-6 text-ink">
        <MobileScrollHeader
          backHref={`/g/${groupId}`}
          backLabel="Back to group"
          title="New Tournament"
          rightSlot={<MobileScrollStatusPill label="1/2" tone="neutral" />}
        >
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <BackButton
                href={`/g/${groupId}`}
                label="Group"
                ariaLabel="Back to group"
              />
              <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold text-ink bg-white border-2 border-ink">
                Step 1 of 2
              </span>
            </div>

            <header>
              <h1 className="font-display text-3xl sm:text-4xl font-black uppercase tracking-tight text-ink">
                Choose Tournament Format
              </h1>
            </header>
          </div>
        </MobileScrollHeader>

        <div className="space-y-4">
          {/* Card 1: Division Brackets */}
          <div className="bg-white border-2 border-ink rounded-2xl p-5 space-y-3 transition-[transform,background-color,box-shadow,border-color,color,opacity]">
            <div>
              <h2 className="font-display text-2xl font-black uppercase text-ink">
                Division Brackets
              </h2>
              <p className="text-sm font-bold text-neutral-700 mt-1 leading-snug">
                Single-elimination brackets for Men&apos;s, Women&apos;s, and Mixed.
              </p>
            </div>

            <button
              type="button"
              data-testid="select-bracket-tournament-button"
              onClick={() => handleSelectFormat("bracket")}
              className="w-full py-3.5 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white text-base font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] transition-transform active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
            >
              Select Division Brackets →
            </button>
          </div>

          {/* Card 2: Team Tournament */}
          <div className="bg-white border-2 border-ink rounded-2xl p-5 space-y-3 transition-[transform,background-color,box-shadow,border-color,color,opacity]">
            <div>
              <h2 className="font-display text-2xl font-black uppercase text-ink">
                Team Tournament
              </h2>
              <p className="text-sm font-bold text-neutral-700 mt-1 leading-snug">
                Auto-balanced team-vs-team play with locked doubles pairs.
              </p>
            </div>

            <button
              type="button"
              data-testid="select-team-tournament-button"
              onClick={() => handleSelectFormat("team_dual")}
              className="w-full py-3.5 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white text-base font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] transition-transform active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
            >
              Select Team Tournament →
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-dvh w-full p-4 sm:p-6 max-w-xl mx-auto space-y-6 text-ink">
      <FlowStepHeader
        onBack={() => handleSelectFormat(null)}
        backButtonLabel="← Change Format"
        backAriaLabel="Change format"
        stepNumber={2}
        totalSteps={2}
        title={
          selectedFormat === "team_dual"
            ? "Create Team Tournament"
            : "Create Division Tournament"
        }
        compactTitle={selectedFormat === "team_dual" ? "Team Tournament" : "New Tournament"}
        subtitle={
          selectedFormat === "team_dual"
            ? "Pair partners and balance teams for the clash."
            : "Select divisions and players to generate randomized tournament brackets."
        }
        headingClassName="font-display text-3xl sm:text-4xl font-black uppercase tracking-tight text-black"
      />

      {selectedFormat === "team_dual" ? (
        <TeamTournamentCreationForm
          groupId={groupId}
          groupName={groupName}
          initialPlayers={initialPlayers}
        />
      ) : (
        <TournamentCreationForm
          groupId={groupId}
          groupName={groupName}
          initialPlayers={initialPlayers}
        />
      )}
    </main>
  );
}

