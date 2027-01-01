"use client";

import type { ReactNode } from "react";
import { ClientTime } from "@/components/ui/client-date-time";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { RellyMascot } from "@/components/ui/relly-mascot";
import { MatchTeamNames, type MatchTeamPlayer } from "@/components/sessions/match-team-names";
import { eloToDupr, formatSessionDuprDelta } from "@/lib/domain/rating-display";
import { getSessionSummaryRellyPose } from "@/lib/sessions/session-stats";
import { toTitleCase } from "@/lib/utils/format-name";
import type { CourtChoice } from "@/lib/matchmaking/court-rebalance";
import { CourtPresetCard } from "@/components/rounds/court-adjustment-modal";

export function SessionGroupBadge({ groupName }: { groupName: string }) {
  return (
    <div className="flex items-center gap-2">
      <span
        className="inline-block w-2.5 h-2.5 rounded-full bg-accent border border-black shrink-0"
        aria-hidden="true"
      />
      <span className="text-xs font-black text-black/80 tracking-wide">
        {groupName}
      </span>
    </div>
  );
}

export function SessionTimeRange({
  startedAt,
  endedAt,
  durationFormatted,
}: {
  startedAt: Date | string;
  endedAt?: Date | string | null;
  durationFormatted?: string | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-neutral-700">
      <ClientTime date={startedAt} />
      {endedAt && (
        <>
          <span aria-hidden="true">–</span>
          <ClientTime date={endedAt} />
        </>
      )}
      {durationFormatted && (
        <>
          <span aria-hidden="true">·</span>
          <span>{durationFormatted}</span>
        </>
      )}
    </div>
  );
}

export interface ViewerSessionStatsSummary {
  wins: number;
  losses: number;
  gamesPlayed: number;
}

export interface ViewerRatingChangeSummary {
  before: number;
  after: number;
}

export interface ViewerTimeRangeSummary {
  durationFormatted: string;
  start: Date | string;
  end: Date | string;
}

export function CompletedSessionEmptyState({
  message,
  testId,
}: {
  message: string;
  testId?: string;
}) {
  return (
    <div
      data-testid={testId}
      className="rounded-2xl border-2 border-black bg-surface p-6 text-center space-y-2"
    >
      <RellyMascot pose="confused" size="md" className="mx-auto" />
      <p className="text-sm font-bold text-neutral-600">{message}</p>
    </div>
  );
}

export function PersonalSessionSummaryCard({
  stats,
  ratingChange,
  timeRange,
}: {
  stats: ViewerSessionStatsSummary;
  ratingChange: ViewerRatingChangeSummary | null;
  timeRange?: ViewerTimeRangeSummary | null;
}) {
  const rellyPose = getSessionSummaryRellyPose(stats, ratingChange);
  return (
    <div
      data-testid="personal-session-summary"
      className="p-4 rounded-2xl border-2 border-black bg-accent/25 flex items-center gap-3"
    >
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-xs font-black uppercase tracking-wider text-neutral-800">
            Your Session
          </span>
          <div className="flex items-center gap-2.5 text-xs sm:text-sm font-bold text-neutral-700">
            <span>
              <strong className="font-black text-black">{stats.wins}</strong>{" "}
              {stats.wins === 1 ? "win" : "wins"}
            </span>
            <span aria-hidden="true" className="text-neutral-600">
              ·
            </span>
            <span>
              <strong className="font-black text-black">{stats.losses}</strong>{" "}
              {stats.losses === 1 ? "loss" : "losses"}
            </span>
            <span aria-hidden="true" className="text-neutral-600">
              ·
            </span>
            <span>
              <strong className="font-black text-black">{stats.gamesPlayed}</strong>{" "}
              {stats.gamesPlayed === 1 ? "game" : "games"}
            </span>
          </div>
        </div>
        {timeRange && (
          <div
            data-testid="personal-session-duration"
            className="flex flex-wrap items-center gap-1.5 text-xs sm:text-sm font-bold text-neutral-700"
          >
            <span>
              You were there{" "}
              <strong className="font-black text-black">{timeRange.durationFormatted}</strong>
            </span>
            <span aria-hidden="true" className="text-neutral-600">
              ·
            </span>
            <span>
              <ClientTime date={timeRange.start} />
              {" – "}
              <ClientTime date={timeRange.end} />
            </span>
          </div>
        )}
        {ratingChange ? (() => {
          const { formatted: deltaFormatted, isPositive, isNegative } = formatSessionDuprDelta(
            ratingChange.after - ratingChange.before,
          );
          return (
            <div
              data-testid="personal-rating-change"
              className="flex items-baseline gap-2 flex-wrap pt-1 border-t border-black/10"
            >
              <span className="text-xs font-black uppercase tracking-wider text-neutral-600">
                Rating
              </span>
              <span className="font-display text-2xl sm:text-3xl font-black text-black">
                {eloToDupr(ratingChange.before).toFixed(3)}
                <span className="text-neutral-600 mx-1.5 font-normal">→</span>
                {eloToDupr(ratingChange.after).toFixed(3)}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-black border ${
                  isPositive
                    ? "bg-emerald-100 text-emerald-800 border-emerald-300"
                    : isNegative
                    ? "bg-red-100 text-red-700 border-red-300"
                    : "bg-neutral-100 text-neutral-700 border-neutral-300"
                }`}
              >
                {deltaFormatted}
              </span>
            </div>
          );
        })() : (
          <p
            data-testid="personal-rating-change"
            className="text-xs sm:text-sm font-bold text-neutral-600 pt-1 border-t border-black/10"
          >
            Your rating didn&apos;t change this session.
          </p>
        )}
      </div>
      <RellyMascot pose={rellyPose} size="sm" className="self-center" />
    </div>
  );
}

export interface SessionStandingStat {
  id: string;
  name: string;
  wins: number;
  losses: number;
  gamesPlayed: number;
  winRate: number;
}

export function SessionStandingsCard({
  stats,
  className = "bg-white border-2 border-black rounded-2xl p-5 sm:p-6 space-y-4",
}: {
  stats: SessionStandingStat[];
  className?: string;
}) {
  if (stats.length === 0) return null;
  return (
    <section className={className}>
      <div className="space-y-1">
        <div className="flex items-center gap-2.5">
          <span
            className="inline-block w-1.5 h-6 rounded-full bg-accent border border-black shrink-0"
            aria-hidden="true"
          />
          <h2 className="font-display text-2xl font-black uppercase tracking-tight text-black leading-none">
            Standings
          </h2>
        </div>
        <p className="text-xs font-bold text-neutral-700 pl-4">
          {stats.length} player{stats.length === 1 ? "" : "s"} · Ranked by wins
        </p>
      </div>
      <div className="divide-y-2 divide-neutral-100">
        {stats.map((stat) => (
          <div key={stat.id} className="py-2.5 flex items-center justify-between gap-2">
            <span className="font-bold text-black text-sm truncate">
              {toTitleCase(stat.name)}
            </span>
            <div className="flex items-center gap-2 shrink-0">
              <span className="font-mono text-xs font-black px-2 py-0.5 rounded-lg border-2 border-black bg-neutral-50">
                {stat.wins}W – {stat.losses}L
              </span>
              <span className="text-xs font-bold text-neutral-600 tabular-nums w-9 text-right">
                {stat.gamesPlayed > 0 ? `${stat.winRate}%` : "—"}
              </span>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export function CompletedMatchTeamRow({
  players,
  viewerPlayerId,
  fallbackLabel,
  score,
  isWinner,
}: {
  players: readonly MatchTeamPlayer[];
  viewerPlayerId: string | null | undefined;
  fallbackLabel: string;
  score: number;
  isWinner: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className={isWinner ? "font-black text-black" : "font-medium text-neutral-700"}>
        <MatchTeamNames
          players={players}
          viewerPlayerId={viewerPlayerId}
          fallbackLabel={fallbackLabel}
        />
      </span>
      <span
        className={`font-mono text-xs px-2 py-0.5 rounded border-2 border-black font-black tabular-nums ${
          isWinner ? "bg-accent text-black" : "bg-neutral-100 text-neutral-800"
        }`}
      >
        {score}
      </span>
    </div>
  );
}

export function CourtCountStepper({
  courts,
  canDecrease,
  canIncrease,
  onDecrease,
  onIncrease,
}: {
  courts: number;
  canDecrease: boolean;
  canIncrease: boolean;
  onDecrease: () => void;
  onIncrease: () => void;
}) {
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <button
        type="button"
        aria-label="Decrease courts"
        disabled={!canDecrease}
        onClick={onDecrease}
        className="w-10 h-10 rounded-xl bg-white hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed text-lg font-black text-black flex items-center justify-center border-2 border-black shadow-[2px_2px_0px_0px_#000] cursor-pointer"
      >
        -
      </button>
      <div className="text-center min-w-[44px]">
        <span
          aria-label="Court count"
          className="font-display text-xl font-black text-black leading-none block"
        >
          {courts}
        </span>
        <span className="block text-[11px] font-bold text-neutral-500 mt-0.5 leading-none">
          {courts === 1 ? "Court" : "Courts"}
        </span>
      </div>
      <button
        type="button"
        aria-label="Increase courts"
        disabled={!canIncrease}
        onClick={onIncrease}
        className="w-10 h-10 rounded-xl bg-white hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-40 disabled:cursor-not-allowed text-lg font-black text-black flex items-center justify-center border-2 border-black shadow-[2px_2px_0px_0px_#000] cursor-pointer"
      >
        +
      </button>
    </div>
  );
}

const COURT_SIZE_OPTIONS = [
  { value: "4", label: "4 players · 2v2" },
  { value: "3", label: "3 players · 2v1" },
  { value: "2", label: "2 players · 1v1" },
];

export function CourtSizeRows({
  courtPlayerCounts,
  courts,
  disabled = false,
  onChange,
}: {
  courtPlayerCounts: number[];
  courts: number;
  disabled?: boolean;
  onChange: (index: number, size: 2 | 3 | 4) => void;
}) {
  return (
    <div className="divide-y divide-divider border-t border-divider">
      {courtPlayerCounts.slice(0, courts).map((size, index) => (
        <div key={index} className="flex items-center justify-between gap-2 py-2.5 font-bold">
          <span className="text-sm font-bold text-black shrink-0">Court {index + 1}</span>
          <CustomDropdown
            ariaLabel={`Players on court ${index + 1}`}
            value={String(size)}
            onChange={(val) => onChange(index, Number(val) as 2 | 3 | 4)}
            disabled={disabled}
            align="right"
            options={COURT_SIZE_OPTIONS}
            sizeVariant="xs"
            className="min-w-0 flex-1 max-w-[175px]"
            buttonClassName="w-full justify-between rounded-xl py-2 px-3 text-xs"
          />
        </div>
      ))}
    </div>
  );
}

export function CourtPresetList({
  choices,
  presentCount,
  courtCount,
  isChoiceCurrent,
  isChoiceDisabled,
  testIdPrefix,
  onApplyChoice,
  header,
}: {
  choices: CourtChoice[];
  presentCount: number;
  courtCount: number;
  isChoiceCurrent: (choice: CourtChoice) => boolean;
  isChoiceDisabled: (choice: CourtChoice, isCurrent: boolean) => boolean;
  testIdPrefix: string;
  onApplyChoice: (choice: CourtChoice) => void;
  header?: ReactNode;
}) {
  return (
    <>
      {header}
      <div className="flex flex-col gap-2.5">
        {choices.map((choice) => {
          const isCurrent = isChoiceCurrent(choice);
          return (
            <CourtPresetCard
              key={choice.id}
              choice={choice}
              presentCount={presentCount}
              courtCount={courtCount}
              isSelected={isCurrent}
              disabled={isChoiceDisabled(choice, isCurrent)}
              testId={`${testIdPrefix}-${choice.id}`}
              onClick={() => onApplyChoice(choice)}
            />
          );
        })}
      </div>
    </>
  );
}
