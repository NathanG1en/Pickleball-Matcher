"use client";

import { RoundGenerationIndicator } from "@/components/rounds/round-generation-indicator";
import { Button } from "@/components/ui/button";
import { ShuffleIcon } from "@/components/ui/icons";

/** The fixed bottom bar for an organizer: Reshuffle, and Start Round or Enter Scores. */
export function RoundActionBar({
  status,
  allowRegenerate,
  onRegenerate,
  onStart,
  onEnterResults,
  isPending,
  isGeneratingRound,
  isValidLineup,
}: {
  status: "proposed" | "started" | "completed";
  allowRegenerate: boolean;
  onRegenerate?: () => void;
  onStart: () => void;
  onEnterResults?: () => void;
  isPending: boolean;
  isGeneratingRound: boolean;
  isValidLineup: boolean;
}) {
  return (
    <div className="mobile-action-bar session-fixed-action-bar px-3 py-2.5 sm:px-4 sm:py-3 bg-surface/95 backdrop-blur-md border-t-2 border-black shadow-[0px_-4px_0px_0px_rgba(0,0,0,0.06)]">
      <div className="w-full flex flex-wrap items-center gap-2.5 sm:gap-3">
        {allowRegenerate && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onRegenerate}
            disabled={isPending || isGeneratingRound}
            data-testid="reshuffle-matchups-button"
            className="flex-1 min-h-12 py-2 px-3 bg-white text-black border-2 border-black rounded-xl text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2"
          >
            {isGeneratingRound ? (
              <RoundGenerationIndicator />
            ) : (
              <>
                <ShuffleIcon className="h-4 w-4 shrink-0" />
                <span>Reshuffle</span>
              </>
            )}
          </Button>
        )}

        {status === "proposed" && (
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={onStart}
            disabled={isPending || isGeneratingRound || !isValidLineup}
            className="flex-1 min-h-12 py-2 px-3 bg-accent hover:bg-accent-hover text-black border-2 border-black rounded-xl text-sm sm:text-base font-black"
          >
            Start Round
          </Button>
        )}

        {status === "started" && (
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={onEnterResults}
            disabled={isPending}
            className="flex-1 min-h-12 py-2 px-3 bg-accent hover:bg-accent-hover text-black border-2 border-black rounded-xl text-sm sm:text-base font-black"
          >
            Enter Scores
          </Button>
        )}
      </div>
    </div>
  );
}
