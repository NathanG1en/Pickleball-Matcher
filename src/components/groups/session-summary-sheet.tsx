"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import type { PastSessionData } from "./past-sessions-list";
import { useHydrated } from "@/lib/utils/hydration";

function formatCourtDuration(startedAt: string, endedAt: string | null): string {
  if (!endedAt) return "—";
  const ms = new Date(endedAt).getTime() - new Date(startedAt).getTime();
  if (!Number.isFinite(ms) || ms <= 0) return "—";
  const totalMinutes = Math.round(ms / 60000);
  if (totalMinutes < 60) {
    return `${totalMinutes}m`;
  }
  const hours = totalMinutes / 60;
  return `${hours.toFixed(1).replace(/\.0$/, "")}h`;
}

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

  const stats = useMemo(() => {
    if (!session) {
      return {
        playerCount: 0,
        topDuo: null as { label: string; wins: number; losses: number } | null,
        closestMatches: [] as { id: string; label: string; score: string }[],
      };
    }

    const uniquePlayers = new Set<string>();
    const duoStats = new Map<string, { label: string; wins: number; losses: number }>();
    const scoredMatches: { id: string; label: string; score: string; diff: number }[] = [];

    for (const round of session.rounds) {
      for (const idOrName of round.sittingPlayerIds ?? round.sittingNames) {
        uniquePlayers.add(idOrName);
      }

      for (const m of round.matches) {
        for (const idOrName of m.team1PlayerIds ?? m.team1Names) {
          uniquePlayers.add(idOrName);
        }
        for (const idOrName of m.team2PlayerIds ?? m.team2Names) {
          uniquePlayers.add(idOrName);
        }

        if (m.status === "completed" && m.team1Score !== null && m.team2Score !== null) {
          const diff = Math.abs(m.team1Score - m.team2Score);
          const t1Label = m.team1Names.join(" / ") || "Team 1";
          const t2Label = m.team2Names.join(" / ") || "Team 2";
          scoredMatches.push({
            id: m.id,
            label: `${t1Label} vs ${t2Label}`,
            score: `${m.team1Score} – ${m.team2Score}`,
            diff,
          });

          const t1Won = m.team1Score > m.team2Score;
          const t2Won = m.team2Score > m.team1Score;

          const recordDuo = (names: readonly string[], won: boolean, lost: boolean) => {
            if (names.length < 2) return;
            const sorted = [...names].sort((a, b) => a.localeCompare(b));
            const key = sorted.join(" & ");
            const existing = duoStats.get(key) ?? { label: key, wins: 0, losses: 0 };
            if (won) existing.wins += 1;
            if (lost) existing.losses += 1;
            duoStats.set(key, existing);
          };

          recordDuo(m.team1Names, t1Won, t2Won);
          recordDuo(m.team2Names, t2Won, t1Won);
        }
      }
    }

    const sortedDuos = [...duoStats.values()].sort((a, b) => {
      if (b.wins !== a.wins) return b.wins - a.wins;
      if (a.losses !== b.losses) return a.losses - b.losses;
      return a.label.localeCompare(b.label);
    });

    const closestMatches = scoredMatches
      .sort((a, b) => a.diff - b.diff)
      .slice(0, 2)
      .map(({ id, label, score }) => ({ id, label, score }));

    return {
      playerCount: uniquePlayers.size,
      topDuo: sortedDuos[0] ?? null,
      closestMatches,
    };
  }, [session]);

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
        <div className="rounded-2xl border-2 border-black bg-[#ccff00] p-3 text-center">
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
          <span className="shrink-0 rounded-full border-2 border-black bg-[#ccff00] px-2.5 py-1 font-mono text-xs font-black text-black">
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
          className="w-full py-3 px-4 rounded-2xl border-2 border-black bg-[#FFFDF7] hover:bg-neutral-100 text-black font-black text-sm cursor-pointer transition-colors"
        >
          Done
        </button>
      </div>
    </BottomSheet>
  );
}
