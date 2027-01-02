"use client";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import type { PastSessionData } from "./past-sessions-list";
import { formatCourtDuration, summarizeSessionRounds } from "@relly/core/domain/session-summary";
import { useHydrated } from "@/lib/utils/hydration";

export function SessionSummarySheet({
  isOpen,
  onClose,
  groupId,
  session: incomingSession,
}: {
  isOpen: boolean;
  onClose: () => void;
  groupId: string;
  session: PastSessionData | null;
}) {
  const isHydrated = useHydrated();
  const [retainedSession, setRetainedSession] = useState<PastSessionData | null>(incomingSession);

  if (incomingSession && incomingSession !== retainedSession) {
    setRetainedSession(incomingSession);
  }

  const session = incomingSession ?? retainedSession;

  const stats = useMemo(() => summarizeSessionRounds(session?.rounds ?? []), [session]);

  if (!session) {
    return null;
  }

  const formattedDate = isHydrated
    ? new Date(session.startedAt).toLocaleDateString("en-US", { month: "short", day: "numeric" }).toUpperCase()
    : "";
  const courtTime = formatCourtDuration(session.startedAt, session.endedAt);

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Session Summary"
      dataTestId="session-summary-sheet"
      closeButtonTestId="close-session-summary-button"
      closeButtonAriaLabel="Close session summary"
    >
      {/* Header */}
      <div className="space-y-1.5 pr-14">
        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-900 text-xs font-black uppercase tracking-wide">
          {formattedDate ? `${formattedDate} · ` : ""}
          {session.status === "completed" ? "COMPLETED" : "IN PROGRESS"}
        </span>
        <h2 className="font-display text-2xl sm:text-3xl font-black uppercase text-black leading-none">
          Session Summary
        </h2>
      </div>

      {/* 3 Stat Tiles */}
      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-2xl border-2 border-black bg-white p-3 text-center">
          <div className="font-display text-2xl font-black text-black leading-tight">
            {stats.playerCount}
          </div>
          <div className="text-[11px] font-bold uppercase tracking-wide text-neutral-600 mt-0.5">
            Players
          </div>
        </div>
        <div className="rounded-2xl border-2 border-black bg-white p-3 text-center">
          <div className="font-display text-2xl font-black text-black leading-tight">
            {session.totalGames}
          </div>
          <div className="text-[11px] font-bold uppercase tracking-wide text-neutral-600 mt-0.5">
            Games
          </div>
        </div>
        <div className="rounded-2xl border-2 border-black bg-accent p-3 text-center">
          <div className="font-display text-2xl font-black text-black leading-tight">
            {courtTime}
          </div>
          <div className="text-[11px] font-bold uppercase tracking-wide text-black mt-0.5">
            Court Time
          </div>
        </div>
      </div>

      {/* Top Duo */}
      {stats.topDuo && (
        <div className="rounded-2xl border-2 border-black bg-white p-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-[11px] font-black uppercase tracking-wide text-neutral-600">
              🏆 Top Duo
            </div>
            <div className="text-sm sm:text-base font-black text-black truncate mt-0.5">
              {stats.topDuo.label}
            </div>
          </div>
          <span className="shrink-0 rounded-full border-2 border-black bg-accent px-2.5 py-1 font-mono text-xs font-black text-black">
            {stats.topDuo.wins}W – {stats.topDuo.losses}L
          </span>
        </div>
      )}

      {/* Closest Matches */}
      {stats.closestMatches.length > 0 && (
        <div className="rounded-2xl border-2 border-black bg-white p-3.5 space-y-2">
          <div className="text-[11px] font-black uppercase tracking-wide text-neutral-600">
            Closest Matches
          </div>
          <div className="space-y-1.5">
            {stats.closestMatches.map((m) => (
              <div key={m.id} className="flex items-center justify-between gap-3 text-xs sm:text-sm">
                <span className="font-bold text-neutral-800 truncate">{m.label}</span>
                <span className="font-mono font-black text-black shrink-0">{m.score}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bottom Actions */}
      <div className="space-y-2 pt-1">
        <Link
          href={`/g/${groupId}/sessions/${session.id}`}
          onClick={onClose}
          data-testid="session-summary-link"
          className="flex items-center justify-center w-full py-3 px-4 rounded-2xl border-2 border-black bg-white hover:bg-neutral-50 text-black font-black text-sm shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity]"
        >
          View Full Session →
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="w-full py-3 px-4 rounded-2xl border-2 border-black bg-surface hover:bg-neutral-100 text-black font-black text-sm cursor-pointer transition-colors"
        >
          Done
        </button>
      </div>
    </BottomSheet>
  );
}
