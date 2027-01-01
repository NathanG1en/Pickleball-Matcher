"use client";

import type { StayTogetherPair } from "@/lib/matchmaking/types";
import React, { useState } from "react";
import { BackButton } from "@/components/ui/back-button";
import { FlowStepHeader } from "@/components/groups/flow-step-header";
import { MobileScrollHeader, MobileScrollStatusPill } from "@/components/ui/mobile-scroll-header";
import { useRouter } from "next/navigation";

import { createPlayerAction } from "@/app/actions/players";
import { startSessionAction } from "@/app/actions/sessions";
import { startOpenPlaySessionAction } from "@/app/actions/open-play";
import {
  AttendanceManager,
  type AttendancePlayer,
} from "@/components/attendance/attendance-manager";
import { StayTogetherEditor } from "@/components/attendance/stay-together-editor";
import { Button } from "@/components/ui/button";
import { checkSessionAndRedirectIfSignedOut } from "@/lib/auth/client-session-guard";
import { createIdempotencyKey } from "@/lib/utils/idempotency";

export type SessionFormat = "normal" | "open_play";

export function NewSessionClient({
  groupId,
  initialPlayers,
  initialType,
}: {
  groupId: string;
  initialPlayers: readonly AttendancePlayer[];
  initialType?: SessionFormat;
}) {
  const router = useRouter();
  const [selectedFormat, setSelectedFormat] = useState<SessionFormat | null>(
    initialType ?? null
  );
  const [players, setPlayers] = useState<readonly AttendancePlayer[]>(initialPlayers);
  const [normalStep, setNormalStep] = useState<"attendance" | "stay_together">("attendance");
  const [normalConfig, setNormalConfig] = useState<{
    courtCount: number;
    courtPlayerCounts: (2 | 3 | 4)[];
    selectedPlayerIds: string[];
  } | null>(null);
  const [stayTogetherPairs, setStayTogetherPairs] = useState<readonly StayTogetherPair[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);

  const scrollToTop = () => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  };

  const goToNormalStep = (step: "attendance" | "stay_together") => {
    setNormalStep(step);
    scrollToTop();
  };

  const handleSelectFormat = (format: SessionFormat | null) => {
    setSelectedFormat(format);
    setNormalStep("attendance");
    setNormalConfig(null);
    setStayTogetherPairs([]);
    setError(null);
    scrollToTop();
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (format) {
        url.searchParams.set("type", format);
      } else {
        url.searchParams.delete("type");
      }
      window.history.replaceState(null, "", url.toString());
    }
  };

  const handleAddGuest = async (name: string, rating: number = 3.5, gender?: "male" | "female") => {
    try {
      const res = await createPlayerAction({
        groupId,
        name,
        gender,
        initialRating: rating,
        idempotencyKey: createIdempotencyKey("guest"),
      });
      if (res.ok) {
        setPlayers((prev) => [...prev, res.data]);
      } else {
        if (res.error === "Not authorized" && (await checkSessionAndRedirectIfSignedOut())) {
          return;
        }
        setError(res.error);
      }
    } catch {
      setError("Failed to add player.");
    }
  };

  const handleStartNormalSession = async (data: {
    courtCount: number;
    courtPlayerCounts: (2 | 3 | 4)[];
    selectedPlayerIds: string[];
    stayTogetherPairs: readonly StayTogetherPair[];
  }) => {
    setError(null);
    setIsPending(true);

    try {
      const res = await startSessionAction({
        groupId,
        courtCount: data.courtCount,
        courtPlayerCounts: data.courtPlayerCounts,
        playerIds: data.selectedPlayerIds,
        stayTogetherPairs: data.stayTogetherPairs,
        idempotencyKey: createIdempotencyKey("session"),
      });

      if (!res.ok) {
        if (res.error === "Not authorized" && (await checkSessionAndRedirectIfSignedOut())) {
          return;
        }
        setError(res.error);
        setIsPending(false);
        return;
      }

      router.replace(`/g/${groupId}/sessions/${res.data.id}`);
    } catch {
      setError("An unexpected error occurred while starting the session.");
      setIsPending(false);
    }
  };

  const handleStartOpenPlay = async () => {
    setError(null);
    setIsPending(true);

    try {
      const res = await startOpenPlaySessionAction({
        groupId,
      });

      if (!res.ok) {
        if (res.error === "Not authorized" && (await checkSessionAndRedirectIfSignedOut())) {
          return;
        }
        setError(res.error);
        setIsPending(false);
        return;
      }

      router.replace(`/g/${groupId}/sessions/${res.data.id}`);
    } catch {
      setError("An unexpected error occurred while starting open play.");
      setIsPending(false);
    }
  };

  if (selectedFormat !== "normal") {
    return (
      <main key="step-format" className="min-h-dvh p-4 sm:p-6 lg:p-8 max-w-xl md:max-w-3xl lg:max-w-5xl mx-auto space-y-6 text-black">
        <MobileScrollHeader
          key="scroll-step-format"
          backHref={`/g/${groupId}`}
          backLabel="Back to group"
          title="New Session"
          rightSlot={<MobileScrollStatusPill label="1/3" tone="neutral" />}
          className="space-y-6"
        >
          <div className="flex items-center justify-between">
            <BackButton
              href={`/g/${groupId}`}
              label="Group"
              ariaLabel="Back to group"
            />
            <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold text-black bg-white border-2 border-black">
              Step 1 · Format
            </span>
          </div>

          <header>
            <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-black uppercase tracking-tight text-black">
              Choose Session Format
            </h1>
            <p className="text-sm font-bold text-neutral-700 mt-1">
              Select how you want to organize matches today.
            </p>
          </header>
        </MobileScrollHeader>

        {error && (
          <div role="alert" className="p-4 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-sm">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Card 1: Normal Session */}
          <div
            className="bg-white border-2 border-black rounded-2xl p-5 sm:p-6 space-y-4 transition-[transform,background-color,box-shadow,border-color,color,opacity] flex flex-col justify-between"
          >
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black">
                Normal Session
              </h2>
              <p className="text-sm font-bold text-neutral-700 mt-1 leading-snug">
                Auto-paired rounds with fair sit-outs.
              </p>
            </div>

            <ul className="text-xs font-bold text-neutral-800 space-y-1.5 bg-neutral-50 p-3.5 rounded-2xl border-2 border-black/10">
              <li className="flex items-center gap-2">
                <span className="text-lime-600 font-black">✓</span> Algorithmic partner &amp; opponent pairings
              </li>
              <li className="flex items-center gap-2">
                <span className="text-lime-600 font-black">✓</span> Balanced court assignments &amp; sit-out rotation
              </li>
              <li className="flex items-center gap-2">
                <span className="text-lime-600 font-black">✓</span> Synchronized rounds with official score submission
              </li>
            </ul>

            <button
              type="button"
              data-testid="select-normal-session-button"
              onClick={() => handleSelectFormat("normal")}
              className="w-full py-3.5 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white text-base font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] transition-transform active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
            >
              Select Normal Session →
            </button>
          </div>

          {/* Card 2: Open Play Session */}
          <div
            className="bg-white border-2 border-black rounded-2xl p-5 sm:p-6 space-y-4 transition-[transform,background-color,box-shadow,border-color,color,opacity] flex flex-col justify-between"
          >
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black">
                Open Play
              </h2>
              <p className="text-sm font-bold text-neutral-700 mt-1 leading-snug">
                Pick your own teams and log games.
              </p>
            </div>

            <ul className="text-xs font-bold text-neutral-800 space-y-1.5 bg-neutral-50 p-3.5 rounded-2xl border-2 border-black/10">
              <li className="flex items-center gap-2">
                <span className="text-lime-600 font-black">✓</span> Players can join, leave, or re-enter anytime
              </li>
              <li className="flex items-center gap-2">
                <span className="text-lime-600 font-black">✓</span> Self-service match submission for 1v1 singles or 2v2 doubles
              </li>
              <li className="flex items-center gap-2">
                <span className="text-lime-600 font-black">✓</span> Continuous open play with real-time rating updates
              </li>
            </ul>

            <button
              type="button"
              disabled={isPending}
              data-testid="select-open-play-button"
              onClick={handleStartOpenPlay}
              className="w-full py-3.5 px-4 rounded-xl bg-black hover:bg-neutral-800 text-white text-base font-bold shadow-[2px_2px_0px_0px_rgba(0,0,0,0.3)] transition-transform active:translate-x-0.5 active:translate-y-0.5 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isPending ? "Starting Open Play..." : "Start Open Play →"}
            </button>
          </div>
        </div>
        {error && (
          <div role="alert" className="p-4 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-900 font-bold text-sm">
            {error}
          </div>
        )}
      </main>
    );
  }

  if (normalStep === "stay_together" && normalConfig) {
    return (
        <main
          key="step-stay-together"
          className="min-h-dvh p-4 sm:p-6 lg:p-8 pb-28 lg:pb-28 max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto space-y-6 text-black"
        >
          <FlowStepHeader
            key="scroll-step-stay-together"
            onBack={() => goToNormalStep("attendance")}
            backButtonLabel="← Back to Players"
            backAriaLabel="Back to players"
            backTestId="back-to-players-button"
            stepNumber={3}
            totalSteps={3}
            title="Stay Together Pairings"
            compactTitle="Stay Together"
            subtitle="Keep any pairs together as teammates?"
          />

          {error && (
            <div role="alert" className="p-4 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-sm">
              {error}
            </div>
          )}

          <div className="space-y-4">
            <StayTogetherEditor
              players={players}
              pairs={stayTogetherPairs}
              eligibleIds={normalConfig.selectedPlayerIds}
              onChange={setStayTogetherPairs}
              disabled={isPending}
            />
          </div>

          {/* Fixed Bottom Action Bar anchored to viewport bottom (above mobile nav) */}
          <div
            data-testid="stay-together-action-bar"
            className="mobile-action-bar session-fixed-action-bar bg-surface border-t-2 border-ink px-4 pt-3"
          >
            <div className="max-w-xl lg:max-w-5xl xl:max-w-6xl mx-auto flex items-center justify-between gap-4">
              <div className="text-left">
                <p className="text-base font-bold text-ink tracking-tight">
                  {normalConfig.selectedPlayerIds.length} players · {stayTogetherPairs.length} {stayTogetherPairs.length === 1 ? "pair" : "pairs"}
                </p>
              </div>
              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={isPending}
                onClick={() =>
                  handleStartNormalSession({
                    courtCount: normalConfig.courtCount,
                    courtPlayerCounts: normalConfig.courtPlayerCounts,
                    selectedPlayerIds: normalConfig.selectedPlayerIds,
                    stayTogetherPairs,
                  })
                }
                data-testid="start-session-button"
                className="flex-1 max-w-xs text-lg"
              >
                {isPending ? "Starting..." : "Start Session"}
              </Button>
            </div>
          </div>
        </main>
      );
    }

    return (
      <main key="step-attendance" className="min-h-dvh p-4 sm:p-6 lg:p-8 max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto space-y-6 text-black">
        <FlowStepHeader
          key="scroll-step-attendance"
          onBack={() => handleSelectFormat(null)}
          backButtonLabel="← Change Format"
          backAriaLabel="Change format"
          stepNumber={2}
          totalSteps={3}
          title="Start Matchmaking"
          subtitle="Pick available courts and who showed up to play."
        />

        <div className="space-y-4">
          {error && (
            <div role="alert" className="p-4 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-sm">
              {error}
            </div>
          )}

          <AttendanceManager
            groupId={groupId}
            players={players}
            courtCount={normalConfig?.courtCount}
            selectedPlayerIds={normalConfig?.selectedPlayerIds}
            isPending={isPending}
            onSubmit={(data) => {
              setNormalConfig({
                courtCount: data.courtCount,
                courtPlayerCounts: data.courtPlayerCounts,
                selectedPlayerIds: data.selectedPlayerIds,
              });
              setStayTogetherPairs((prev) =>
                prev.filter((pair) => pair.every((id) => data.selectedPlayerIds.includes(id)))
              );
              goToNormalStep("stay_together");
            }}
            onAddGuest={handleAddGuest}
          />
        </div>
      </main>
    );
}
