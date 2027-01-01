"use client";

import { Button } from "@/components/ui";
import { RallyScene } from "@/components/moments/scenes";
import { RoundGenerationIndicator } from "@/components/rounds/round-generation-indicator";

/** No lineup yet: the organizer generates the next round or adds a game; players wait. */
export function WaitingForRoundCard({
  canManage,
  nextRoundNumber,
  isPending,
  isGeneratingRound,
  onGenerate,
  onAddGame,
}: {
  canManage: boolean;
  nextRoundNumber: number;
  isPending: boolean;
  isGeneratingRound: boolean;
  onGenerate: () => void;
  onAddGame: () => void;
}) {
  return (
    <div className="text-center p-8 bg-white rounded-2xl border-[3px] border-black space-y-4">
      {!canManage && <RallyScene />}
      <p className="font-display text-xl font-black uppercase text-black">
        {canManage ? "Ready for the next round?" : "Waiting for Next Round"}
      </p>
      {canManage ? (
        <div className="flex flex-wrap items-center justify-center gap-3">
          <Button type="button" variant="primary" onClick={onGenerate} disabled={isPending} className="text-lg">
            {isGeneratingRound ? <RoundGenerationIndicator /> : `Generate Round ${nextRoundNumber}`}
          </Button>
          <Button type="button" variant="secondary" onClick={onAddGame} disabled={isPending} className="text-lg shrink-0">
            + Add Game
          </Button>
        </div>
      ) : (
        <p className="text-sm font-bold text-neutral-600">The organizer has not started the next round yet.</p>
      )}
    </div>
  );
}
