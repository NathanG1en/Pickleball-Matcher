"use client";

import type { StayTogetherPair } from "@/lib/matchmaking/types";
import React, { useId, useState } from "react";
import { BackButton } from "@/components/ui/back-button";
import { FlowStepHeader } from "@/components/groups/flow-step-header";
import { SessionFormatOptions } from "@/components/groups/session-format-options";
import { MobileScrollHeader, MobileScrollStatusPill } from "@/components/ui/mobile-scroll-header";
import { useRouter } from "next/navigation";

import {
  addGuestAccountToGroupAction,
  addPlayerByAccountIdAction,
  createPlayerAction,
  type SearchPlayerResult,
} from "@/app/actions/players";
import { startSessionAction } from "@/app/actions/sessions";
import { startOpenPlaySessionAction } from "@/app/actions/open-play";
import {
  AttendanceManager,
  type AttendancePlayer,
} from "@/components/attendance/attendance-manager";
import { StayTogetherEditor } from "@/components/attendance/stay-together-editor";
import type { AddGuestInput, AddPlayerResult } from "@/components/players/add-player-sheet";
import type { SharedGroupGuestSummary } from "@/lib/domain/types";
import { Button } from "@/components/ui/button";
import { checkSessionAndRedirectIfSignedOut } from "@/lib/auth/client-session-guard";
import { buildSessionDateFromInput, toLocalDateInputValue } from "@/lib/utils/date";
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
  const dateInputId = `${useId()}-open-play-start-date`;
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
  const [openPlayDate, setOpenPlayDate] = useState(() => toLocalDateInputValue());
  const todayStr = toLocalDateInputValue();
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

  const runRosterAdd = async (
    action: () => Promise<{ ok: true; data: AttendancePlayer } | { ok: false; error: string }>,
    fallbackError: string,
  ): Promise<AddPlayerResult> => {
    try {
      const res = await action();
      if (res.ok) {
        setPlayers((prev) => (prev.some((p) => p.id === res.data.id) ? prev : [...prev, res.data]));
        return { ok: true };
      }
      if (res.error === "Not authorized" && (await checkSessionAndRedirectIfSignedOut())) {
        return { ok: false, error: "Not authorized" };
      }
      return { ok: false, error: res.error ?? fallbackError };
    } catch {
      return { ok: false, error: fallbackError };
    }
  };

  const handleAddAccount = (account: SearchPlayerResult) =>
    runRosterAdd(
      () => addPlayerByAccountIdAction({ groupId, accountId: account.accountId }),
      "Failed to add player.",
    );

  const handleAddSharedGuest = (guest: SharedGroupGuestSummary) =>
    runRosterAdd(
      () => addGuestAccountToGroupAction({ groupId, guestAccountId: guest.guestAccountId }),
      "Failed to add guest.",
    );

  const handleAddGuest = (input: AddGuestInput) =>
    runRosterAdd(
      () =>
        createPlayerAction({
          groupId,
          name: input.name,
          gender: input.gender,
          initialRating: input.rating,
          idempotencyKey: createIdempotencyKey("guest"),
        }),
      "Failed to add player.",
    );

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
      let startedAt: string | undefined;
      if (openPlayDate && openPlayDate !== todayStr) {
        const parsed = buildSessionDateFromInput(openPlayDate);
        if (!parsed) {
          setError("Enter a valid session date.");
          setIsPending(false);
          return;
        }
        startedAt = parsed.toISOString();
      }
      const res = await startOpenPlaySessionAction({
        groupId,
        startedAt,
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
      <main key="step-format" className="min-h-dvh w-full p-4 sm:p-6 lg:p-8 max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto space-y-6 text-ink">
        <MobileScrollHeader
          key="scroll-step-format"
          backHref={`/g/${groupId}`}
          backLabel="Back to group"
          title="New Session"
          rightSlot={<MobileScrollStatusPill label="1/3" tone="neutral" />}
        >
          <div className="space-y-6">
            <div className="flex items-center justify-between">
              <BackButton
                href={`/g/${groupId}`}
                label="Group"
                ariaLabel="Back to group"
              />
              <span className="inline-block px-2.5 py-0.5 rounded-full text-xs font-bold text-ink bg-white border-2 border-ink">
                Step 1 of 3
              </span>
            </div>

            <header>
              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-black uppercase tracking-tight text-ink">
                Choose Session Format
              </h1>
            </header>
          </div>
        </MobileScrollHeader>

        {error && (
          <div role="alert" className="p-3 rounded-xl bg-rose-50 border-2 border-rose-300 text-rose-900 font-bold text-sm">
            {error}
          </div>
        )}

        <SessionFormatOptions
          matchmakingAction={{
            type: "button",
            onClick: () => handleSelectFormat("normal"),
          }}
          openPlayDate={openPlayDate}
          maxDate={todayStr}
          dateInputId={dateInputId}
          onOpenPlayDateChange={setOpenPlayDate}
          onStartOpenPlay={handleStartOpenPlay}
          isStartingOpenPlay={isPending}
          headingLevel="h2"
          layout="grid"
        />
      </main>
    );
  }

  if (normalStep === "stay_together" && normalConfig) {
    return (
        <main
          key="step-stay-together"
          className="min-h-dvh w-full p-4 sm:p-6 lg:p-8 pb-28 lg:pb-28 max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto space-y-6 text-black"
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
      <main key="step-attendance" className="min-h-dvh w-full p-4 sm:p-6 lg:p-8 max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl mx-auto space-y-6 text-black">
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
            onAddAccount={handleAddAccount}
            onAddSharedGuest={handleAddSharedGuest}
            onAddGuest={handleAddGuest}
          />
        </div>
      </main>
    );
}
