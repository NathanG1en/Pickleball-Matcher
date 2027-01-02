"use client";

import React, { useState } from "react";
import { DividedList, DividedListRow } from "@/components/ui/divided-list";
import { ShowMoreToggle } from "@/components/ui/show-more-toggle";
import { TargetIcon } from "@/components/ui/icons";
import { PickleballMedal } from "@/components/training/pickleball-medal";
import { EditableAttemptRow } from "@/components/training/drill-history-client";
import { didHitTarget, splitMetricParts } from "@/lib/domain/training-calculator";
import { formatLastResultValue, formatShortDate } from "@/lib/domain/training-history";
import type { ChallengeTemplateRecord, TrainingResultRecord } from "@/lib/domain/types";

export interface AttemptListProps {
  readonly challenge: ChallengeTemplateRecord;
  readonly results: readonly TrainingResultRecord[];
  readonly targetBenchmark?: number | null;
  readonly personalBest?: number | null;
  /** Optional map of resultId -> podium rank (1 | 2 | 3). Falls back to PB rank 1 matching personalBest. */
  readonly podiumRankById?: Readonly<Record<string, 1 | 2 | 3>>;
  readonly groupId?: string | null;
  readonly currentUserId?: string | null;
  readonly currentGuestPlayerId?: string | null;
  /** When set, caps the initial rows shown and renders a ShowMoreToggle button. */
  readonly initialVisibleCount?: number;
  /** Adds horizontal row padding when rendered inside a full-bleed bordered card. */
  readonly paddedRows?: boolean;
  /** Optional section heading rendered above a bordered card wrapper (with count summary). */
  readonly sectionHeading?: string;
}

export function AttemptList({
  challenge,
  results,
  targetBenchmark,
  personalBest = null,
  podiumRankById,
  groupId = null,
  currentUserId = null,
  currentGuestPlayerId = null,
  initialVisibleCount,
  paddedRows = false,
  sectionHeading,
}: AttemptListProps) {
  const [expanded, setExpanded] = useState(false);

  const effectiveTarget = targetBenchmark ?? challenge.defaultTargetGoal ?? null;
  const visibleResults =
    initialVisibleCount && !expanded ? results.slice(0, initialVisibleCount) : results;
  const hiddenCount = results.length - visibleResults.length;

  const isOwnResult = (r: TrainingResultRecord) => {
    if (!currentUserId && !currentGuestPlayerId) return true;
    if (currentUserId === "signed-in") return true;
    return (
      (currentUserId !== null && r.accountId === currentUserId) ||
      (currentGuestPlayerId !== null && r.loggedByPlayerId === currentGuestPlayerId)
    );
  };

  const isAcceptedPartnerResult = (r: TrainingResultRecord) =>
    !isOwnResult(r) &&
    (r.participants ?? []).some(
      (p) =>
        p.status === "accepted" &&
        ((currentUserId !== null && p.accountId === currentUserId) ||
          (currentGuestPlayerId !== null && p.playerId === currentGuestPlayerId)),
    );

  const listContent = (
    <DividedList as="ul">
      {visibleResults.map((r, index) => {
        const formatted = formatLastResultValue(challenge, {
          scorePrimary: r.scorePrimary,
          scoreSecondary: r.scoreSecondary ?? null,
          metricValue: r.metricValue,
        });
        const parts = splitMetricParts({
          trackingFormat: challenge.trackingFormat,
          metricValue: r.metricValue,
          scoreUnit: challenge.scoreUnit,
          scorePrimary: r.scorePrimary,
        });
        const dateObj = r.recordedAt instanceof Date ? r.recordedAt : new Date(r.recordedAt);
        const dateLabel = formatShortDate(dateObj);
        const fullDateLabel = dateObj.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        });
        const partnerEntries = (r.participants ?? [])
          .filter((p) => p.role === "partner" && p.playerName)
          .map((p) => {
            if (challenge.trackingFormat === "accuracy") {
              if (p.scorePrimary != null && p.scoreSecondary != null && p.scoreSecondary > 0) {
                return `${p.playerName}: ${p.scorePrimary}/${p.scoreSecondary}`;
              }
              if (p.metricValue != null) {
                return `${p.playerName}: ${Math.round(p.metricValue)}%`;
              }
              return p.playerName!;
            }
            if (p.scorePrimary != null) {
              const suffix = challenge.trackingFormat === "timed" ? "s" : "";
              return `${p.playerName}: ${p.scorePrimary}${suffix}`;
            }
            if (p.metricValue != null) {
              const suffix = challenge.trackingFormat === "timed" ? "s" : "";
              return `${p.playerName}: ${p.metricValue}${suffix}`;
            }
            return p.playerName!;
          });

        const explicitRank = podiumRankById?.[r.id];
        const isPbMatch =
          personalBest != null && Math.abs(r.metricValue - personalBest) < 0.001;
        const medalRank: 1 | 2 | 3 | undefined =
          explicitRank ?? (isPbMatch ? 1 : undefined);

        const hitTarget = didHitTarget(
          r.metricValue,
          effectiveTarget,
          challenge.higherIsBetter,
        );

        const canModify = isOwnResult(r) || isAcceptedPartnerResult(r);
        const isPartner = isAcceptedPartnerResult(r);

        return (
          <DividedListRow
            key={r.id}
            as="li"
            data-testid={`attempt-row-${r.id}`}
            data-target-hit={hitTarget ? "true" : undefined}
            className={`${index === 0 && paddedRows ? "border-t-0" : ""} ${
              paddedRows ? "px-4 py-3.5" : "px-2 py-3 -mx-2 rounded-xl"
            } ${hitTarget ? "bg-accent/20" : ""}`.trim()}
          >
            <EditableAttemptRow
              resultId={r.id}
              challenge={challenge}
              groupId={groupId ?? null}
              initialScorePrimary={r.scorePrimary}
              initialScoreSecondary={r.scoreSecondary}
              initialNotes={r.notes}
              initialRecordedAt={dateObj}
              attemptLabel={`${formatted} on ${dateLabel}`}
              canEdit={canModify}
              canDelete={canModify}
              deleteInsideEdit={false}
              isPartnerAttempt={isPartner}
            >
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display text-2xl font-black text-black leading-none tabular-nums">
                  {parts.value}
                </span>
                {parts.unit && (
                  <span className="text-sm font-extrabold text-black">{parts.unit}</span>
                )}
                {medalRank && <PickleballMedal rank={medalRank} size={22} />}
                {hitTarget && (
                  <span
                    role="img"
                    aria-label="Target hit"
                    title="Target hit"
                    data-testid={`target-hit-${r.id}`}
                    className="inline-flex h-[22px] w-[22px] items-center justify-center rounded-full border-[1.5px] border-black bg-accent text-black shrink-0"
                  >
                    <TargetIcon className="h-3.5 w-3.5" />
                  </span>
                )}
              </div>
              <span className="text-xs font-semibold text-neutral-600 block mt-0.5">
                {fullDateLabel}
                {partnerEntries.length > 0 ? ` · w/ ${partnerEntries.join(", ")}` : ""}
              </span>
              {r.notes && (
                <span className="text-xs font-medium text-black block mt-1">
                  &ldquo;{r.notes}&rdquo;
                </span>
              )}
            </EditableAttemptRow>
          </DividedListRow>
        );
      })}
    </DividedList>
  );

  if (sectionHeading) {
    return (
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between gap-2">
          <h2
            id="attempts-heading"
            className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none"
          >
            {sectionHeading}
          </h2>
          <span className="text-xs font-bold text-neutral-600 tabular-nums">
            {visibleResults.length < results.length
              ? `${visibleResults.length} of ${results.length} total`
              : `${results.length} total`}
          </span>
        </div>
        <div className="bg-surface border-2 border-black rounded-2xl overflow-hidden">
          {listContent}
          {initialVisibleCount && results.length > initialVisibleCount && (
            <div className="border-t-2 border-neutral-100 p-3">
              <ShowMoreToggle
                expanded={expanded}
                onToggle={() => setExpanded((prev) => !prev)}
                collapsedLabel={`Show ${hiddenCount} more`}
                expandedLabel="Show fewer"
                variant="block"
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div>
      {listContent}
      {initialVisibleCount && results.length > initialVisibleCount && (
        <div className="pt-2">
          <ShowMoreToggle
            expanded={expanded}
            onToggle={() => setExpanded((prev) => !prev)}
            collapsedLabel={`Show ${hiddenCount} more`}
            expandedLabel="Show fewer"
            variant="block"
          />
        </div>
      )}
    </div>
  );
}
