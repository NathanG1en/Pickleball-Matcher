"use client";

import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { AvatarContent } from "@/components/players/avatar-content";
import { CloseButton } from "@/components/ui/close-button";
import { useDialogFocusTrap } from "@/components/ui/use-dialog-focus-trap";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import { getWrapSummaryRows, type RecapPageData } from "@/lib/recap/recap-engine";
import {
  copyRecapImageBlob,
  copyRecapText,
  downloadRecapImageBlob,
  shareRecapWrapSlide,
} from "@/lib/recap/share-card";
import { formatSynergyPercent } from "@/lib/synergy/display";
import { bouncingBallAnimation } from "./bouncing-ball-animation";
import { RecapLottie } from "./recap-lottie";
import { RecapRally } from "./recap-rally";

export function CoverPage({ year, playerName }: { year: number; playerName: string }) {
  return (
    <div className="recap-cover recap-poster-cover" tabIndex={0} role="region" aria-label="Recap cover">
      <h1 className="recap-cover-title font-display uppercase">Pickleball<br />Recap <span className="sr-only">{year}</span></h1>
      <div className="recap-cover-court" aria-hidden="true">
        <span className="recap-cover-net" />
        <RecapLottie animationData={bouncingBallAnimation} className="recap-cover-ball" />
        <p className="recap-cover-year font-display">{year}</p>
      </div>
      <div className="recap-cover-signature">
        <p className="font-display">{playerName}&apos;s season.</p>
        <p className="font-mono">Every game. Every connection.</p>
      </div>
    </div>
  );
}

export function RecapChapterPage({ page, pageNumber }: { page: RecapPageData; pageNumber: number }) {
  switch (page.kind) {
    case "year-intro":
      return <YearIntroPage page={page} pageNumber={pageNumber} />;
    case "regular":
      return <RegularPage page={page} pageNumber={pageNumber} />;
    case "personality":
      return <PersonalityPage page={page} pageNumber={pageNumber} />;
    case "winning-numbers":
      return <WinningNumbersPage page={page} pageNumber={pageNumber} />;
    case "partner":
      return <PartnerPage page={page} pageNumber={pageNumber} />;
    case "giant-slayer":
      return <GiantSlayerPage page={page} pageNumber={pageNumber} />;
    case "rating-journey":
      return <RatingJourneyPage page={page} pageNumber={pageNumber} />;
    case "group-identity":
      return <GroupIdentityPage page={page} pageNumber={pageNumber} />;
    case "nemesis":
      return <NemesisPage page={page} pageNumber={pageNumber} />;
    case "its-complicated":
      return <ItsComplicatedPage page={page} pageNumber={pageNumber} />;
    case "unfinished-business":
      return <UnfinishedBusinessPage page={page} pageNumber={pageNumber} />;
    case "revenge-tour":
      return <RevengeTourPage page={page} pageNumber={pageNumber} />;
    case "power-couple":
      return <PowerCouplePage page={page} pageNumber={pageNumber} />;
    case "peoples-champion":
      return <PeoplesChampionPage page={page} pageNumber={pageNumber} />;
    case "chronically-booked":
      return <ChronicallyBookedPage page={page} pageNumber={pageNumber} />;
    case "plot-armor":
      return <PlotArmorPage page={page} pageNumber={pageNumber} />;
    case "almost-there":
      return <AlmostTherePage page={page} pageNumber={pageNumber} />;
    case "group-menace":
      return <GroupMenacePage page={page} pageNumber={pageNumber} />;
    case "serial-rematcher":
      return <SerialRematcherPage page={page} pageNumber={pageNumber} />;
    case "loyalty-award":
      return <LoyaltyAwardPage page={page} pageNumber={pageNumber} />;
    case "glow-up":
      return <GlowUpPage page={page} pageNumber={pageNumber} />;
    case "comeback-arc":
      return <ComebackArcPage page={page} pageNumber={pageNumber} />;
    case "group-celebrity":
      return <GroupCelebrityPage page={page} pageNumber={pageNumber} />;
    case "dynamic-duo":
      return <DynamicDuoPage page={page} pageNumber={pageNumber} />;
    case "upset-of-the-season":
      return <UpsetOfTheSeasonPage page={page} pageNumber={pageNumber} />;
    case "group-villain":
      return <GroupVillainPage page={page} pageNumber={pageNumber} />;
    case "plot-twist":
      return <PlotTwistPage page={page} pageNumber={pageNumber} />;
    case "wrap":
      return <WrapPage page={page} pageNumber={pageNumber} />;
  }
}

function PageFooter({ pageNumber }: { pageNumber: number }) {
  return <p className="recap-poster-footer font-mono"><span>Pickleball Recap</span><span>{String(pageNumber).padStart(2, "0")}</span></p>;
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value)));
}

function parseScorePair(scoreLine: string): readonly [number, number] | null {
  const match = scoreLine.match(/(\d+)\s*[-–]\s*(\d+)/);
  if (!match) return null;
  const a = Number(match[1]);
  const b = Number(match[2]);
  if (!Number.isFinite(a) || !Number.isFinite(b) || (a === 0 && b === 0)) return null;
  return [a, b];
}

function PosterMeterBar({
  label,
  percent,
  showMidpoint = false,
  fillClassName = "bg-black",
}: {
  label: string;
  percent: number;
  showMidpoint?: boolean;
  fillClassName?: string;
}) {
  const clamped = clampPercent(percent);
  return (
    <div className="recap-graph-card" data-testid="recap-meter-graph">
      <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[10px] font-extrabold uppercase text-neutral-800">
        <span>{label}</span>
        <span className="text-black">{clamped}%</span>
      </div>
      <div className="recap-meter-track" aria-hidden="true">
        <div
          className={`recap-meter-fill recap-anim-meter ${fillClassName}`}
          style={{ width: `${clamped}%` }}
        />
        {showMidpoint && <span className="recap-meter-midpoint" />}
      </div>
    </div>
  );
}

function PosterSplitBar({
  leftLabel,
  leftValue,
  rightLabel,
  rightValue,
  middleLabel,
  middleValue = 0,
  leftClassName = "bg-black",
  middleClassName = "bg-[#fde047]",
  rightClassName = "bg-[#FFFDF7]",
}: {
  leftLabel: string;
  leftValue: number;
  rightLabel: string;
  rightValue: number;
  middleLabel?: string;
  middleValue?: number;
  leftClassName?: string;
  middleClassName?: string;
  rightClassName?: string;
}) {
  const total = Math.max(1, leftValue + middleValue + rightValue);
  const leftPct = (leftValue / total) * 100;
  const middlePct = (middleValue / total) * 100;
  const rightPct = Math.max(0, 100 - leftPct - middlePct);

  return (
    <div className="recap-graph-card" data-testid="recap-split-graph">
      <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[10px] font-extrabold uppercase text-neutral-800">
        <span>
          {leftLabel} <span className="text-black">{leftValue}</span>
        </span>
        {middleLabel && middleValue > 0 && (
          <span>
            {middleLabel} <span className="text-black">{middleValue}</span>
          </span>
        )}
        <span>
          {rightLabel} <span className="text-black">{rightValue}</span>
        </span>
      </div>
      <div className="recap-split-track" aria-hidden="true">
        {leftValue > 0 && (
          <div className={`recap-split-seg recap-anim-meter ${leftClassName}`} style={{ width: `${leftPct}%` }} />
        )}
        {middleValue > 0 && (
          <div className={`recap-split-seg recap-anim-meter ${middleClassName}`} style={{ width: `${middlePct}%` }} />
        )}
        {rightValue > 0 && (
          <div className={`recap-split-seg recap-anim-meter ${rightClassName}`} style={{ width: `${rightPct}%` }} />
        )}
      </div>
    </div>
  );
}

function YearIntroPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "year-intro" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-3 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      {page.hasMatches ? (
        <div className="mt-5 flex min-h-0 flex-1 flex-col justify-center gap-3">
          <RecapRally />
          <div className="recap-anim-1 recap-season-total">
            <p className="recap-poster-number font-display">{page.totalMatches}</p>
            <p className="font-display uppercase recap-season-label">
              {page.totalMatches === 1 ? "Match Played" : "Matches Played"}
            </p>
          </div>

          <div className="recap-poster-panel recap-anim-2 grid grid-cols-3 divide-x-2 divide-black text-center">
            <div className="recap-anim-score-left py-2.5">
              <p className="font-display text-2xl font-black leading-none text-black">{page.wins}</p>
              <p className="mt-1 font-mono text-[11px] font-extrabold uppercase text-black">Wins</p>
            </div>
            <div className="recap-anim-score-right py-2.5">
              <p className="font-display text-2xl font-black leading-none text-black">{page.losses}</p>
              <p className="mt-1 font-mono text-[11px] font-extrabold uppercase text-black">Losses</p>
            </div>
            <div className="py-2.5">
              <p className="font-display text-2xl font-black leading-none text-black">{page.winRatePercent}%</p>
              <p className="mt-1 font-mono text-[11px] font-extrabold uppercase text-black">Win Rate</p>
            </div>
          </div>

          {page.ratingDeltaDupr && (
            <p className="recap-anim-3 text-center font-mono text-xs font-extrabold uppercase text-neutral-700">
              Rating shift: <span className="text-black">{page.ratingDeltaDupr} DUPR</span>
            </p>
          )}
        </div>
      ) : (
        <div className="recap-anim-1 mt-6 flex flex-1 items-center justify-center">
          <div className="rounded-xl border-2 border-dashed border-black/40 bg-white/70 p-5 text-center">
            <p className="font-display text-xl font-black uppercase text-black">Court is open</p>
            <p className="mt-1.5 text-xs font-bold text-neutral-700">
              Join a session and record matches to unlock your full season story.
            </p>
          </div>
        </div>
      )}

      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function RegularPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "regular" }>;
  pageNumber: number;
}) {
  const maxMonth = Math.max(1, ...page.monthlyCounts.map((m) => m.count));

  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-panel recap-anim-1">
          <div className="mb-1.5 flex items-center justify-between font-mono text-[10px] font-extrabold uppercase text-neutral-700">
            <span>Matches By Month</span>
            <span className="text-black">Peak: {maxMonth}</span>
          </div>
          <div className="recap-regular-bars relative flex items-end gap-1 border-b-2 border-black pb-1" aria-hidden="true">
            <div className="pointer-events-none absolute inset-x-0 top-1/2 border-t border-dashed border-black/25" />
            {page.monthlyCounts.map((m, idx) => {
              const heightPct = m.count > 0 ? Math.max(14, Math.round((m.count / maxMonth) * 100)) : 6;
              return (
                <div key={m.month} className="relative z-10 flex flex-1 flex-col items-center gap-1">
                  <div className="recap-regular-bar-track flex w-full items-end">
                    <div
                      className={`recap-anim-bar w-full rounded-t border border-black ${
                        m.isPeak ? "bg-[#ccff00]" : m.count > 0 ? "bg-neutral-800" : "bg-neutral-200"
                      }`}
                      style={{
                        height: `${heightPct}%`,
                        ["--recap-bar-delay" as string]: `${260 + idx * 28}ms`,
                      }}
                    />
                  </div>
                  <span className="font-mono text-[9px] font-bold text-neutral-700">{m.month[0]}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="recap-anim-2 grid grid-cols-3 gap-2 text-center">
          <div className="recap-poster-panel px-2 py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.activeWeeks}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Active Wks</p>
          </div>
          <div className="recap-poster-panel px-2 py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.avgMatchesPerWeek}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Matches / Wk</p>
          </div>
          <div className="recap-poster-panel px-2 py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.uniquePartners}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Partners</p>
          </div>
        </div>
      </div>

      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function PersonalityPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "personality" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-2xl font-black uppercase leading-none text-black">
        Your Pickleball Personality
      </h2>

      <div className="mt-4 flex flex-1 flex-col items-center justify-center text-center">
        <div className="recap-poster-panel recap-personality-title recap-anim-stamp px-5 py-5">
          <p className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.archetype}</p>
          <p className="mt-2 font-subtitle text-xs font-extrabold text-neutral-900">{page.headline}</p>
        </div>

        <p className="recap-anim-2 mt-4 text-sm font-bold leading-snug text-neutral-800">{page.description}</p>

        {page.traits.length > 0 && (
          <div className="recap-anim-3 mt-3 flex flex-wrap justify-center gap-2">
            {page.traits.map((trait) => (
              <span
                key={trait}
                className="recap-personality-trait font-mono"
              >
                {trait}
              </span>
            ))}
          </div>
        )}
      </div>

      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function WinningNumbersPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "winning-numbers" }>;
  pageNumber: number;
}) {
  const dominantScores = page.mostDominantWin ? parseScorePair(page.mostDominantWin.scoreLine) : null;

  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 grid grid-cols-2 gap-2.5">
          <div className="recap-poster-panel relative p-3 text-center">
            {!page.mostDominantWin && (
              <span
                aria-hidden="true"
                className="recap-anim-lime-ring pointer-events-none absolute -inset-1.5 rounded-2xl border-[3px] border-[#ccff00]"
              />
            )}
            <p className="font-display text-3xl font-black leading-none text-black">{page.longestWinStreak}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Best Win Streak</p>
            {page.streakDateRange && (
              <p className="mt-0.5 font-mono text-[10px] font-bold text-neutral-500">{page.streakDateRange}</p>
            )}
          </div>
          <div className="recap-poster-panel p-3 text-center">
            <p className="font-display text-3xl font-black leading-none text-black">
              {page.avgPointDiff > 0 ? `+${page.avgPointDiff}` : page.avgPointDiff}
            </p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Avg Point Diff</p>
          </div>
        </div>

        {page.mostDominantWin && (
          <div className="recap-poster-feature recap-poster-panel recap-anim-2 relative p-4 text-center">
            <span
              aria-hidden="true"
              className="recap-anim-lime-ring pointer-events-none absolute -inset-1.5 rounded-2xl border-[3px] border-[#ccff00]"
            />
            <p className="font-mono text-[10px] font-black uppercase text-black">Most Dominant Win</p>
            <p className="mt-1 font-display text-4xl font-black leading-none text-black">
              {page.mostDominantWin.scoreLine}
            </p>
            <p className="mt-1.5 text-xs font-extrabold text-black">{page.mostDominantWin.matchupLabel}</p>
            <p className="mt-0.5 text-[11px] font-bold text-neutral-800">in {page.mostDominantWin.groupName}</p>
          </div>
        )}

        <div className="recap-anim-3">
          {dominantScores ? (
            <PosterSplitBar
              leftLabel="You"
              leftValue={Math.max(dominantScores[0], dominantScores[1])}
              rightLabel="Opp"
              rightValue={Math.min(dominantScores[0], dominantScores[1])}
              leftClassName="bg-black"
              rightClassName="bg-[#FFFDF7]"
            />
          ) : (
            <PosterMeterBar label="Season Win Rate" percent={page.winRatePercent} showMidpoint />
          )}
        </div>
      </div>

      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function PartnerPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "partner" }>;
  pageNumber: number;
}) {
  const hasPartner = Boolean(page.partnerName);

  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-none text-black">{page.headline}</h2>
      {hasPartner && page.subtitle && (
        <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      )}

      {hasPartner ? (
        <div className="recap-popup-scene mt-3 flex flex-1 flex-col items-center justify-center text-center">
          {/* A pop-up book flap: folds up out of the crease, then the avatar springs up on a paper strip. */}
          <div className="recap-popup-hinge flex min-w-0 max-w-full flex-col items-center" data-testid="recap-popup">
            <div
              aria-hidden="true"
              className={`recap-popup-avatar relative z-10 flex h-20 w-20 items-center justify-center rounded-full border-2 border-black ${getAvatarBgClass(page.partnerName, page.avatarColor)} font-display text-2xl font-black text-black`}
            >
              <AvatarContent
                name={page.partnerName}
                avatarIcon={page.avatarIcon}
                iconClassName="h-9 w-9 text-black"
              />
            </div>
            <svg aria-hidden="true" viewBox="0 0 28 36" className="recap-popup-spring -mt-0.5 h-9 w-7" fill="none">
              <polyline
                points="14,0 3,4.5 25,9 3,13.5 25,18 3,22.5 25,27 3,31.5 14,36"
                stroke="#000"
                strokeWidth="2.5"
                strokeLinejoin="round"
              />
            </svg>
            <div className="recap-partner-name -mt-0.5 px-1 py-3">
              <p className="font-display text-3xl font-black leading-none text-black">{page.partnerName}</p>
              {page.partnerUsername && (
                <p className="mt-1 font-mono text-sm font-bold text-neutral-700">@{page.partnerUsername}</p>
              )}
            </div>
          </div>
          <div aria-hidden="true" className="w-52 border-t-2 border-dashed border-black/40" />

          {page.synergyPercent !== null ? (
            <p
              className={`recap-popup-tag relative mt-4 rounded-full border-2 border-black px-3.5 py-1 font-mono text-sm font-extrabold uppercase ${
                page.synergyPercent > 0
                  ? "bg-emerald-100 text-emerald-950"
                  : page.synergyPercent < 0
                    ? "bg-rose-100 text-rose-950"
                    : "bg-white text-black"
              }`}
            >
              {formatSynergyPercent(page.synergyPercent)} Synergy
            </p>
          ) : page.winRateTogether !== null ? (
            <p className="recap-popup-tag relative mt-4 rounded-full border-2 border-black bg-[#ccff00] px-3.5 py-1 font-mono text-sm font-extrabold uppercase text-black">
              {page.winRateTogether}% Win Rate Together
            </p>
          ) : null}

          <p className="mt-2.5 font-mono text-xs font-extrabold uppercase text-black">
            {page.matchesTogether} {page.matchesTogether === 1 ? "match" : "matches"} together
          </p>

        </div>
      ) : (
        <p className="mt-4 text-sm font-bold leading-relaxed text-neutral-700">{page.subtitle}</p>
      )}

      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function NemesisPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "nemesis" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      <div className="mt-4 flex flex-1 flex-col items-center justify-center gap-3">
        <div className="recap-poster-panel flex w-full items-center justify-between gap-2 p-4">
          <div className="recap-anim-vs-left flex flex-col items-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-black bg-[#ccff00] font-display text-lg font-black text-black">
              YOU
            </div>
            <p className="mt-1.5 font-display text-3xl font-black leading-none text-black">{page.winsAgainst}</p>
          </div>

          <div className="recap-anim-1 text-center">
            <span className="rounded-full border-2 border-black bg-black px-2.5 py-0.5 font-mono text-xs font-black uppercase text-white">
              VS
            </span>
            <p className="mt-2 font-mono text-xs font-bold text-neutral-600">{page.matchesAgainst} matches</p>
          </div>

          <div className="recap-anim-vs-right flex flex-col items-center text-center">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-full border-2 border-black ${getAvatarBgClass(page.opponentName, page.avatarColor)} font-display text-lg font-black text-black`}
            >
              <AvatarContent
                name={page.opponentName}
                avatarIcon={page.avatarIcon}
                iconClassName="h-6 w-6 text-black"
              />
            </div>
            <p className="mt-1.5 font-display text-3xl font-black leading-none text-black">{page.lossesAgainst}</p>
          </div>
        </div>

        <div className="recap-anim-2 w-full">
          <PosterSplitBar
            leftLabel="You"
            leftValue={page.winsAgainst}
            rightLabel={page.opponentName}
            rightValue={page.lossesAgainst}
            leftClassName="bg-[#ccff00]"
            rightClassName="bg-black"
          />
        </div>

        <p className="recap-anim-2 text-center font-display text-xl font-black text-black">
          {page.opponentName}
        </p>
      </div>

      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function GiantSlayerPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "giant-slayer" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-panel recap-anim-1 p-4">
          <div className="recap-anim-drop-short flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase text-neutral-600">Your Squad</p>
              <p className="truncate text-xs font-extrabold text-black">{page.playerSquadLabel}</p>
            </div>
            <span className="shrink-0 font-mono text-sm font-black text-black">{page.playerDupr} DUPR</span>
          </div>
          <div className="my-2.5 border-t-2 border-dashed border-black/25" />
          <div className="recap-anim-drop-tall flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase text-neutral-600">Opponents</p>
              <p className="truncate text-xs font-extrabold text-black">{page.opponentSquadLabel}</p>
            </div>
            <span className="shrink-0 font-mono text-sm font-black text-black">{page.opponentDupr} DUPR</span>
          </div>
        </div>

        <div className="recap-poster-panel recap-anim-2 grid grid-cols-2 divide-x-2 divide-black text-center text-black">
          <div className="py-2.5">
            <p className="font-display text-2xl font-black leading-none">{page.gapDupr}</p>
            <p className="mt-1 font-mono text-[10px] font-black uppercase">Rating Gap</p>
          </div>
          <div className="py-2.5">
            <p className="font-display text-2xl font-black leading-none">{page.scoreLine}</p>
            <p className="mt-1 font-mono text-[10px] font-black uppercase">Final</p>
          </div>
        </div>
      </div>

      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function RatingJourneyPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "rating-journey" }>;
  pageNumber: number;
}) {
  const min = Math.min(...page.points);
  const max = Math.max(...page.points);
  const span = Math.max(1, max - min);
  const width = 240;
  const height = 76;
  const pad = 8;

  const coords = page.points.map((val, idx) => {
    const x =
      page.points.length === 1 ? width / 2 : pad + (idx / (page.points.length - 1)) * (width - pad * 2);
    const y = height - pad - ((val - min) / span) * (height - pad * 2);
    return { x, y };
  });
  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const lastCoord = coords[coords.length - 1];

  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="mt-2 font-display text-3xl font-black uppercase leading-[0.95] text-black">
        Your Rating Journey
      </h2>
      <p className="recap-rating-caption font-mono">{page.arcTitle}</p>
      <p className="mt-2 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-panel recap-anim-1 p-3">
          <svg viewBox={`0 0 ${width} ${height}`} className="recap-journey-chart w-full" aria-hidden="true">
            <line x1={pad} y1={pad} x2={width - pad} y2={pad} stroke="#000" strokeOpacity="0.16" strokeWidth="1" strokeDasharray="3 3" />
            <line x1={pad} y1={height / 2} x2={width - pad} y2={height / 2} stroke="#000" strokeOpacity="0.16" strokeWidth="1" strokeDasharray="3 3" />
            <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="#000" strokeOpacity="0.28" strokeWidth="1.2" />
            {coords.length >= 2 && (
              <polygon
                fill="#ccff00"
                fillOpacity="0.28"
                points={`${coords[0].x.toFixed(1)},${height - pad} ${polylinePoints} ${lastCoord.x.toFixed(1)},${height - pad}`}
              />
            )}
            <polyline
              className="recap-anim-line"
              pathLength={100}
              fill="none"
              stroke="#000"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />
            {lastCoord && (
              <circle
                className="recap-anim-dot"
                cx={lastCoord.x}
                cy={lastCoord.y}
                r="5"
                fill="#ccff00"
                stroke="#000"
                strokeWidth="2.5"
              />
            )}
          </svg>
        </div>

        <div className="recap-poster-panel recap-anim-2 grid grid-cols-3 divide-x-2 divide-black text-center">
          <div className="py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.startDupr}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Start</p>
          </div>
          <div className="py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.peakDupr}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Peak</p>
          </div>
          <div className="py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.endDupr}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Finish</p>
          </div>
        </div>
      </div>

      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function GroupIdentityPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "group-identity" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-2xl font-black uppercase leading-none text-black">Your Group Identity</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-panel recap-anim-1 p-4 text-center">
          <p className="recap-anim-piece-tl font-display text-2xl font-black leading-tight text-black">
            {page.topGroupName}
          </p>
          <p className="recap-anim-piece-b mt-2 inline-block rounded-full border-2 border-black bg-white px-3 py-0.5 font-mono text-xs font-extrabold uppercase text-black">
            {page.milestone}
          </p>
        </div>

        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="recap-poster-panel p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.topGroupMatches}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Matches Here</p>
          </div>
          <div className="recap-poster-panel p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.topGroupWinRate}%</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Group Win Rate</p>
          </div>
        </div>

        <div className="recap-anim-3">
          <PosterMeterBar label="Group Win Rate" percent={page.topGroupWinRate} showMidpoint />
        </div>
      </div>

      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function WrapPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "wrap" }>;
  pageNumber: number;
}) {
  const [shareStatus, setShareStatus] = useState<"idle" | "sharing" | "copied" | "failed">("idle");
  const [preview, setPreview] = useState<{ blob: Blob; dataUrl: string | null; filename: string } | null>(null);
  const [modalFeedback, setModalFeedback] = useState<"idle" | "downloaded" | "image-copied" | "text-copied" | "failed">("idle");
  const shareDialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(shareDialogRef, Boolean(preview));

  useEffect(() => {
    if (!preview) return;
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") {
        setPreview(null);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [preview]);

  const stopBookGesture = (event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  };

  const handleShare = async (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (shareStatus === "sharing") return;
    setShareStatus("sharing");
    const outcome = await shareRecapWrapSlide(page);
    if (outcome.status === "shared") {
      setShareStatus("idle");
    } else if (outcome.status === "preview") {
      setModalFeedback("idle");
      setPreview({ blob: outcome.blob, dataUrl: outcome.dataUrl, filename: outcome.filename });
      setShareStatus("idle");
    } else {
      setShareStatus(outcome.status === "copied" ? "copied" : "failed");
      setTimeout(() => setShareStatus("idle"), 2000);
    }
  };

  const handleDownload = () => {
    if (!preview) return;
    const ok = downloadRecapImageBlob(preview.blob, preview.filename);
    setModalFeedback(ok ? "downloaded" : "failed");
    setTimeout(() => setModalFeedback("idle"), 2000);
  };

  const handleCopyImage = async () => {
    if (!preview) return;
    const ok = await copyRecapImageBlob(preview.blob);
    setModalFeedback(ok ? "image-copied" : "failed");
    setTimeout(() => setModalFeedback("idle"), 2000);
  };

  const handleCopyText = async () => {
    const ok = await copyRecapText(page.shareText);
    setModalFeedback(ok ? "text-copied" : "failed");
    setTimeout(() => setModalFeedback("idle"), 2000);
  };

  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display uppercase">{page.headline}</h2>
      <div className="recap-keepsake recap-anim-1">
        <div className="recap-keepsake-name">
          <p className="font-display">{page.playerName}</p>
          <p className="font-mono">{page.year}{page.archetype ? ` · ${page.archetype}` : ""}</p>
        </div>
        <div className="recap-keepsake-total">
          <p className="recap-poster-number font-display">{page.totalMatches}</p>
          <p className="font-display uppercase">Matches<br />played.</p>
        </div>
        <dl className="recap-keepsake-details">
          {getWrapSummaryRows(page).map((row) => (
            <div key={row.label}><dt>{row.label}</dt><dd>{row.value}</dd></div>
          ))}
        </dl>
      </div>
      <button
        type="button"
        disabled={shareStatus === "sharing"}
        onPointerDown={stopBookGesture}
        onPointerUp={stopBookGesture}
        onClick={handleShare}
        className="recap-share-button w-full rounded-xl border-2 border-black bg-[#ccff00] px-4 py-2.5 text-sm font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer disabled:opacity-60"
      >
        {shareStatus === "sharing"
          ? "Preparing..."
          : shareStatus === "copied"
            ? "Copied to clipboard!"
            : shareStatus === "failed"
              ? "Could not share recap"
              : "Share Recap"}
      </button>
      <PageFooter pageNumber={pageNumber} />

      {preview &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Share your recap"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setPreview(null)}
          >
            <div
              ref={shareDialogRef}
              tabIndex={-1}
              className="w-full max-w-sm rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 focus:outline-none"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3">
                <h3 className="font-display text-2xl font-black uppercase leading-none text-black">Share Recap</h3>
                <CloseButton
                  onClick={() => setPreview(null)}
                  ariaLabel="Close share dialog"
                />
              </div>
              {preview.dataUrl && (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={preview.dataUrl}
                  alt={`${page.playerName}'s ${page.year} Pickleball Recap card`}
                  className="mt-4 aspect-[3/4] w-full rounded-xl border-2 border-black object-contain bg-[#f7f4ee]"
                />
              )}
              <div className="mt-4 space-y-2.5">
                <button
                  type="button"
                  onClick={handleDownload}
                  className="w-full rounded-xl border-2 border-black bg-[#ccff00] px-4 py-2.5 text-sm font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
                >
                  {modalFeedback === "downloaded" ? "Image Saved!" : "Download Image"}
                </button>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={handleCopyImage}
                    className="rounded-xl border-2 border-black bg-white px-3 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
                  >
                    {modalFeedback === "image-copied" ? "Copied!" : "Copy Image"}
                  </button>
                  <button
                    type="button"
                    onClick={handleCopyText}
                    className="rounded-xl border-2 border-black bg-white px-3 py-2 text-xs font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
                  >
                    {modalFeedback === "text-copied" ? "Copied!" : "Copy Text"}
                  </button>
                </div>
                {modalFeedback === "failed" && (
                  <p className="text-center font-mono text-xs font-bold text-rose-700">
                    Could not copy in this browser. Use Download Image instead.
                  </p>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

function SparklineCard({
  points,
  dotColor = "#ccff00",
  mode = "default",
}: {
  points: readonly number[];
  dotColor?: string;
  mode?: "default" | "glow-up" | "comeback";
}) {
  const min = Math.min(...points);
  const max = Math.max(...points);
  const span = Math.max(1, max - min);
  const width = 240;
  const height = 76;
  const pad = 8;

  const coords = points.map((val, idx) => {
    const x = points.length === 1 ? width / 2 : pad + (idx / (points.length - 1)) * (width - pad * 2);
    const y = height - pad - ((val - min) / span) * (height - pad * 2);
    return { x, y };
  });
  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const firstCoord = coords[0];
  const lastCoord = coords[coords.length - 1];
  const glowDy = firstCoord && lastCoord ? Math.max(12, Math.round(firstCoord.y - lastCoord.y)) : 24;

  let troughIdx = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i] < points[troughIdx]) troughIdx = i;
  }
  if (troughIdx === 0 && coords.length > 2) {
    troughIdx = Math.floor(coords.length / 2);
  }
  const dipPoints = coords
    .slice(0, Math.max(2, troughIdx + 1))
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");
  const recoverPoints = coords
    .slice(Math.max(0, troughIdx))
    .map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`)
    .join(" ");

  return (
    <div className="recap-poster-panel recap-anim-1 p-3">
      <svg viewBox={`0 0 ${width} ${height}`} className="recap-journey-chart w-full" aria-hidden="true">
        <line x1={pad} y1={pad} x2={width - pad} y2={pad} stroke="#000" strokeOpacity="0.16" strokeWidth="1" strokeDasharray="3 3" />
        <line x1={pad} y1={height / 2} x2={width - pad} y2={height / 2} stroke="#000" strokeOpacity="0.16" strokeWidth="1" strokeDasharray="3 3" />
        <line x1={pad} y1={height - pad} x2={width - pad} y2={height - pad} stroke="#000" strokeOpacity="0.28" strokeWidth="1.2" />
        {coords.length >= 2 && firstCoord && lastCoord && (
          <polygon
            fill={dotColor}
            fillOpacity="0.25"
            points={`${firstCoord.x.toFixed(1)},${height - pad} ${polylinePoints} ${lastCoord.x.toFixed(1)},${height - pad}`}
          />
        )}
        {mode === "comeback" ? (
          <>
            <polyline
              className="recap-anim-comeback-dip"
              pathLength={100}
              fill="none"
              stroke="#000"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={dipPoints}
            />
            {coords.length >= 2 && (
              <polyline
                className="recap-anim-comeback-recover"
                pathLength={100}
                fill="none"
                stroke="#ff5d8f"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={recoverPoints}
              />
            )}
          </>
        ) : (
          <polyline
            className={mode === "glow-up" ? undefined : "recap-anim-line"}
            pathLength={mode === "glow-up" ? undefined : 100}
            fill="none"
            stroke="#000"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            points={polylinePoints}
          />
        )}
        {lastCoord && (
          <circle
            className={mode === "glow-up" ? "recap-anim-glow-marker" : "recap-anim-dot"}
            style={mode === "glow-up" ? { ["--recap-glow-dy" as string]: `${glowDy}px` } : undefined}
            cx={lastCoord.x}
            cy={lastCoord.y}
            r="5"
            fill={dotColor}
            stroke="#000"
            strokeWidth="2.5"
          />
        )}
      </svg>
    </div>
  );
}

function ItsComplicatedPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "its-complicated" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-feature recap-poster-panel recap-anim-1 p-4 text-center">
          <p className="recap-anim-tangle-left font-display text-3xl font-black leading-none text-black">
            {page.partnerName}
          </p>
          <p className="recap-anim-tangle-right mt-1.5 font-mono text-xs font-black uppercase text-black">
            {page.sharePercent}% of all matches
          </p>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="recap-poster-panel p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.gamesTogether}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Games Together</p>
          </div>
          <div className="recap-poster-panel p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.winRatePercent}%</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Win Rate</p>
          </div>
        </div>
        <div className="recap-anim-3">
          <PosterMeterBar label="Share of Your Matches" percent={page.sharePercent} />
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function UnfinishedBusinessPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "unfinished-business" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-feature recap-poster-panel recap-anim-1 p-4 text-center">
          <p className="font-mono text-[10px] font-bold uppercase text-neutral-600">Still Undefeated Against You</p>
          <p className="mt-1 font-display text-3xl font-black leading-none text-black">{page.opponentName}</p>
          <svg viewBox="0 0 120 4" className="mx-auto mt-2 h-1 w-28" aria-hidden="true" fill="none">
            <line
              x1="2"
              y1="2"
              x2="104"
              y2="2"
              stroke="#000"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeDasharray="6 4"
              pathLength={100}
              className="recap-anim-dash-draw"
            />
          </svg>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="recap-poster-panel p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.attempts}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Attempts</p>
          </div>
          <div className="recap-poster-panel p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.closestScoreLine}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-black">Closest Match</p>
          </div>
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function RevengeTourPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "revenge-tour" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div
          className="recap-poster-panel recap-anim-1 recap-anim-route-step p-4 text-center"
          style={{ ["--recap-step-delay" as string]: "500ms" }}
        >
          <p className="font-display text-4xl font-black leading-none text-black">{page.revengeWinsCount}</p>
          <p className="mt-1 font-mono text-xs font-black uppercase text-black">
            {page.revengeWinsCount === 1 ? "Revenge Win" : "Revenge Wins"}
          </p>
          <p className="mt-1.5 text-xs font-semibold leading-snug text-neutral-700">
            Rematch wins over opponents who beat you earlier in the season.
          </p>
        </div>
        <div
          className="recap-poster-panel recap-anim-2 recap-anim-route-step p-4 text-center"
          style={{ ["--recap-step-delay" as string]: "550ms" }}
        >
          <p className="font-mono text-[10px] font-bold uppercase text-neutral-600">Sweetest Rematch</p>
          <p className="mt-1 font-display text-2xl font-black text-black">
            {page.rematchScoreLine} vs. {page.topOpponentName}
          </p>
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function PowerCouplePage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "power-couple" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-feature recap-poster-panel recap-anim-stamp -rotate-1 p-4 text-center">
          <p className="font-display text-3xl font-black leading-none text-black">
            <span className="recap-anim-couple-left inline-block">You</span> &amp;{" "}
            <span className="recap-anim-couple-right inline-block">{page.partnerName}</span>
          </p>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="recap-poster-panel p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.winRatePercent}%</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Win Rate</p>
          </div>
          <div className="recap-poster-panel recap-anim-scale-settle p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.gamesTogether}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Games Together</p>
          </div>
        </div>
        <div className="recap-anim-3">
          <PosterMeterBar label="Win Rate Together" percent={page.winRatePercent} showMidpoint />
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function PeoplesChampionPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "peoples-champion" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-feature recap-poster-panel recap-anim-1 recap-anim-crown p-4 text-center">
          <p className="font-display text-5xl font-black leading-none text-black">{page.groupCoveragePercent}%</p>
          <p className="mt-1 font-mono text-xs font-black uppercase text-black">Of Your Group Played With</p>
        </div>
        <div className="recap-anim-2 recap-anim-audience grid grid-cols-2 gap-2.5 text-center">
          <div className="recap-poster-panel p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.uniquePartners}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Unique Partners</p>
          </div>
          <div className="recap-poster-panel p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.uniqueOpponents}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Unique Opponents</p>
          </div>
        </div>
        <div className="recap-anim-3">
          <PosterMeterBar label="Group Coverage" percent={page.groupCoveragePercent} />
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

const CALENDAR_MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"] as const;
const CALENDAR_MONTH_SHORT = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"] as const;
const APP_LAUNCH_YEAR = 2026;
const APP_LAUNCH_MONTH_INDEX = 9; // October 2026

function YearCalendarHeatmap({
  year,
  dailyCounts,
}: {
  year: number;
  dailyCounts: readonly { readonly day: string; readonly count: number }[];
}) {
  const countsByDay = new Map<string, number>();
  for (const entry of dailyCounts) {
    countsByDay.set(entry.day, entry.count);
  }

  const isLaunchYear = year === APP_LAUNCH_YEAR;
  const startMonth = isLaunchYear ? APP_LAUNCH_MONTH_INDEX : 0;
  const startDate = new Date(Date.UTC(year, startMonth, 1));
  const endDate = new Date(Date.UTC(year, 11, 31));
  const totalDays = Math.round((endDate.getTime() - startDate.getTime()) / 86_400_000) + 1;
  const startDow = startDate.getUTCDay();

  const cells: { key: string; col: number; row: number; count: number }[] = [];
  const monthCols: number[] = Array.from({ length: 12 }, () => -1);

  for (let i = 0; i < totalDays; i++) {
    const date = new Date(Date.UTC(year, startMonth, 1 + i));
    const col = Math.floor((startDow + i) / 7);
    const row = (startDow + i) % 7;
    const month = date.getUTCMonth();
    if (monthCols[month] === -1) {
      monthCols[month] = col;
    }
    const key = date.toISOString().slice(0, 10);
    cells.push({ key, col, row, count: countsByDay.get(key) ?? 0 });
  }

  const step = isLaunchYear ? 13 : 6;
  const size = isLaunchYear ? 10.5 : 4.6;
  const radius = isLaunchYear ? 2 : 1;
  const topOffset = isLaunchYear ? 16 : 13;
  const leftOffset = isLaunchYear ? 22 : 1;
  const cols = Math.floor((startDow + totalDays - 1) / 7) + 1;
  const gridHeight = 7 * step;
  const width = leftOffset + cols * step + 2;
  const height = topOffset + gridHeight + 2;
  const launchLineX = 16;
  const launchLabelY = topOffset + gridHeight / 2;

  const getCellStyle = (count: number) => {
    if (count <= 0) return { fill: "#e8e3d8", stroke: "none", strokeWidth: 0 };
    if (count <= 2) return { fill: "#ccff00", stroke: "#000000", strokeWidth: isLaunchYear ? 1 : 0.55 };
    if (count <= 4) return { fill: "#65a30d", stroke: "#000000", strokeWidth: isLaunchYear ? 1 : 0.55 };
    return { fill: "#000000", stroke: "#000000", strokeWidth: isLaunchYear ? 1 : 0.55 };
  };

  return (
    <div className="recap-graph-card" data-testid="recap-calendar-graph">
      <div className="mb-1.5 flex items-center justify-between gap-2 font-mono text-[10px] font-extrabold uppercase text-neutral-800">
        <span>{year} Court Calendar</span>
        <span className="flex items-center gap-1 text-[9px] text-neutral-600" aria-hidden="true">
          <span>Less</span>
          <span className="inline-block h-2 w-2 rounded-[2px] bg-[#e8e3d8]" />
          <span className="inline-block h-2 w-2 rounded-[2px] border border-black bg-[#ccff00]" />
          <span className="inline-block h-2 w-2 rounded-[2px] border border-black bg-[#65a30d]" />
          <span className="inline-block h-2 w-2 rounded-[2px] bg-black" />
          <span>More</span>
        </span>
      </div>
      <svg viewBox={`0 0 ${width} ${height}`} className="w-full" aria-hidden="true">
        {isLaunchYear && (
          <g data-testid="recap-calendar-launch-marker">
            <text
              x={7}
              y={launchLabelY}
              transform={`rotate(-90 7 ${launchLabelY})`}
              textAnchor="middle"
              dominantBaseline="central"
              fontSize="6.5"
              fontWeight="800"
              letterSpacing="0.8"
              fill="#737373"
              fontFamily="var(--font-mono, ui-monospace, monospace)"
            >
              APP LAUNCH
            </text>
            <line
              x1={launchLineX}
              y1={topOffset - 2}
              x2={launchLineX}
              y2={topOffset + gridHeight - 2}
              stroke="#737373"
              strokeWidth="1.2"
              strokeDasharray="3 2.5"
            />
          </g>
        )}
        {monthCols.map((col, monthIdx) =>
          col >= 0 ? (
            <text
              key={monthIdx}
              x={leftOffset + col * step}
              y={isLaunchYear ? 10 : 8.5}
              fontSize={isLaunchYear ? "8" : "7"}
              fontWeight="800"
              fill="#404040"
              fontFamily="var(--font-mono, ui-monospace, monospace)"
            >
              {isLaunchYear ? CALENDAR_MONTH_SHORT[monthIdx] : CALENDAR_MONTH_LETTERS[monthIdx]}
            </text>
          ) : null,
        )}
        {cells.map((cell) => {
          const style = getCellStyle(cell.count);
          return (
            <rect
              key={cell.key}
              x={leftOffset + cell.col * step}
              y={topOffset + cell.row * step}
              width={size}
              height={size}
              rx={radius}
              fill={style.fill}
              stroke={style.stroke}
              strokeWidth={style.strokeWidth}
            />
          );
        })}
      </svg>
    </div>
  );
}

function ChronicallyBookedPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "chronically-booked" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1">
          <YearCalendarHeatmap year={page.calendarYear ?? 2026} dailyCounts={page.dailyCounts ?? []} />
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div
            className="recap-poster-panel recap-anim-cal-dot p-3"
            style={{ ["--recap-dot-delay" as string]: "500ms" }}
          >
            <p className="font-display text-3xl font-black leading-none text-black">{page.maxGamesInWeek}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-black">Best Week</p>
          </div>
          <div
            className="recap-poster-panel recap-anim-cal-dot p-3"
            style={{ ["--recap-dot-delay" as string]: "535ms" }}
          >
            <p className="font-display text-3xl font-black leading-none text-black">{page.maxGamesInDay}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-black">Best Day</p>
          </div>
        </div>
        <div
          className="recap-poster-panel recap-anim-3 recap-anim-cal-dot p-3 text-center"
          style={{ ["--recap-dot-delay" as string]: "570ms" }}
        >
          <p className="font-display text-3xl font-black leading-none text-black">{page.activeDays}</p>
          <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Total Active Playing Days</p>
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function PlotArmorShield() {
  const shieldPath =
    "M80 20 C93 20 103 22.5 107 26 C108.5 27.3 109 29 109 31 V53 C109 70 94.5 81.5 81.5 86.5 C80.5 86.9 79.5 86.9 78.5 86.5 C65.5 81.5 51 70 51 53 V31 C51 29 51.5 27.3 53 26 C57 22.5 67 20 80 20 Z";

  return (
    <div className="recap-anim-scale-settle flex justify-center py-0.5">
      <svg
        aria-hidden="true"
        viewBox="0 0 160 108"
        className="h-28 w-40 overflow-visible"
        fill="none"
      >
        {/* Flat crossed pickleball paddles behind the shield, matching RecapRally */}
        <g transform="rotate(-44 80 54)">
          <rect x="65" y="-2" width="30" height="42" rx="12" fill="#fff" stroke="#000" strokeWidth="2.5" />
          <rect x="76" y="39" width="8" height="58" rx="3.5" fill="#000" />
          <line x1="77.5" y1="87" x2="82.5" y2="87" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
        </g>
        <g transform="rotate(44 80 54)">
          <rect x="65" y="-2" width="30" height="42" rx="12" fill="#fff" stroke="#000" strokeWidth="2.5" />
          <rect x="76" y="39" width="8" height="58" rx="3.5" fill="#000" />
          <line x1="77.5" y1="87" x2="82.5" y2="87" stroke="#fff" strokeWidth="1.6" strokeLinecap="round" />
        </g>

        {/* Flat, playful rounded shield — no 3D shadow or heavy bevel */}
        <path d={shieldPath} fill="#ccff00" />
        {/* Playful flat highlight arc inside top-left */}
        <path
          d="M59 35 C59 31.5 63.5 28.5 71 27.5"
          stroke="#fff"
          strokeWidth="3"
          strokeLinecap="round"
        />
        <path
          d={shieldPath}
          stroke="#000"
          strokeWidth="2.6"
          strokeLinejoin="round"
          pathLength={100}
          className="recap-anim-shield"
        />

        {/* Flat pickleball centerpiece, matching RecapRally's Ball */}
        <circle cx="80" cy="53" r="12" fill="#fff" stroke="#000" strokeWidth="2.4" />
        <circle cx="76" cy="49.5" r="1.5" fill="#000" />
        <circle cx="84" cy="50.5" r="1.5" fill="#000" />
        <circle cx="79.5" cy="54" r="1.5" fill="#000" />
        <circle cx="76.5" cy="57.5" r="1.5" fill="#000" />
        <circle cx="83.5" cy="57" r="1.5" fill="#000" />

        {/* Playful flat sparkle ticks */}
        <path d="M26 52 L31 52 M28.5 49.5 L28.5 54.5" stroke="#000" strokeWidth="2.2" strokeLinecap="round" />
        <path d="M129 52 L134 52 M131.5 49.5 L131.5 54.5" stroke="#000" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </div>
  );
}

function PlotArmorPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "plot-armor" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-3 flex flex-1 flex-col justify-center gap-2.5">
        <PlotArmorShield />
        <div className="recap-anim-1 grid grid-cols-2 gap-2.5 text-center">
          <div className="recap-poster-panel p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.closeWins}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Close Wins</p>
          </div>
          <div className="recap-poster-panel p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.closeWinRatePercent}%</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Clutch Rate</p>
          </div>
        </div>
        <div className="recap-poster-panel recap-anim-2 px-4 py-3.5 text-center">
          <p className="font-mono text-[10px] font-black uppercase text-neutral-600">Closest Victory</p>
          <p className="mt-1 font-display text-4xl font-black leading-none text-black">
            {page.closestVictoryScore}
          </p>
        </div>
        <div className="recap-anim-3">
          <PosterMeterBar label="Clutch Win Rate" percent={page.closeWinRatePercent} showMidpoint />
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function AlmostThereNetClip() {
  return (
    <div className="recap-anim-scale-settle flex justify-center py-0.5">
      <svg
        aria-hidden="true"
        viewBox="0 0 220 92"
        className="h-24 w-56 overflow-visible"
        fill="none"
      >
        {/* Court surface */}
        <line x1="12" y1="82" x2="208" y2="82" stroke="#000" strokeWidth="2.8" strokeLinecap="round" />

        {/* Flat paddle on the left, matching RecapRally */}
        <g transform="rotate(14 36 58)">
          <rect x="26" y="38" width="18" height="25" rx="7.5" fill="#fff" stroke="#000" strokeWidth="2.5" />
          <rect x="32" y="62" width="6" height="14" rx="2.5" fill="#000" />
        </g>

        {/* Incoming dashed shot arc rising right to the top of the net tape */}
        <path
          d="M49 48 Q84 14 118 26"
          stroke="#000"
          strokeWidth="2.2"
          strokeDasharray="4 4"
          strokeLinecap="round"
        />

        {/* Side-on net + crisp white net tape */}
        <rect x="122" y="36" width="8" height="46" fill="#000" fillOpacity="0.14" />
        <line x1="126" y1="36" x2="126" y2="82" stroke="#000" strokeWidth="3" strokeLinecap="round" />
        <rect x="120.5" y="29" width="11" height="8" rx="2.5" fill="#fff" stroke="#000" strokeWidth="2.4" />

        {/* Comic impact ticks at the net tape contact */}
        <line x1="121" y1="22" x2="117" y2="15" stroke="#000" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="127" y1="20" x2="128" y2="12" stroke="#000" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="133" y1="23" x2="139" y2="18" stroke="#000" strokeWidth="2.2" strokeLinecap="round" />

        {/* Short heartbreak bounce-back arc on your side */}
        <path
          d="M118 33 Q102 42 94 54"
          stroke="#000"
          strokeWidth="2.2"
          strokeDasharray="3.5 3.5"
          strokeLinecap="round"
        />

        {/* Flat lime pickleball falling back on your side */}
        <circle cx="90" cy="64" r="9.5" fill="#ccff00" stroke="#000" strokeWidth="2.4" />
        <circle cx="87" cy="61.5" r="1.3" fill="#000" />
        <circle cx="93" cy="62" r="1.3" fill="#000" />
        <circle cx="89.5" cy="65.5" r="1.3" fill="#000" />
        <circle cx="92.5" cy="67.5" r="1.3" fill="#000" />
      </svg>
    </div>
  );
}

function AlmostTherePage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "almost-there" }>;
  pageNumber: number;
}) {
  const closestScores = parseScorePair(page.closestLossScore);
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-3 flex flex-1 flex-col justify-center gap-2.5">
        <AlmostThereNetClip />
        <div className="recap-poster-panel recap-anim-1 p-3.5 text-center">
          <p className="font-display text-4xl font-black leading-none text-black">{page.narrowLosses}</p>
          <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Narrow Losses</p>
        </div>
        <div className="recap-poster-panel recap-anim-2 recap-anim-almost-marker p-3.5 text-center">
          <p className="font-mono text-[10px] font-black uppercase text-black">Closest Loss</p>
          <p className="mt-1 font-display text-3xl font-black leading-none text-black">{page.closestLossScore}</p>
          <p className="mt-1 text-xs font-bold text-black">vs. {page.closestLossOpponent}</p>
        </div>
        {closestScores && (
          <div className="recap-anim-3">
            <PosterSplitBar
              leftLabel="You"
              leftValue={Math.min(closestScores[0], closestScores[1])}
              rightLabel={page.closestLossOpponent}
              rightValue={Math.max(closestScores[0], closestScores[1])}
              leftClassName="bg-[#FFFDF7]"
              rightClassName="bg-black"
            />
          </div>
        )}
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function GroupMenacePage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "group-menace" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-feature recap-poster-panel recap-anim-1 recap-anim-menace-tilt p-4 text-center">
          <p className="font-display text-5xl font-black leading-none text-black">{page.uniqueOpponentsDefeated}</p>
          <p className="mt-1 font-mono text-xs font-black uppercase text-black">Different Opponents Defeated</p>
        </div>
        <div className="recap-poster-panel recap-anim-2 p-3 text-center">
          <p className="font-display text-2xl font-black leading-none text-black">{page.totalWins}</p>
          <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Total Wins</p>
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function SerialRematcherPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "serial-rematcher" }>;
  pageNumber: number;
}) {
  const h2h = parseScorePair(page.recordLabel);
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="recap-perspective-sm mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-feature recap-poster-panel recap-anim-1 recap-anim-flip-target p-4 text-center">
          <p className="font-mono text-[10px] font-bold uppercase text-neutral-600">Most Repeated Matchup</p>
          <p className="mt-1 font-display text-3xl font-black text-black">{page.opponentName}</p>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="recap-poster-panel p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.matchesCount}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-black">Matches</p>
          </div>
          <div className="recap-poster-panel p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.recordLabel}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Head-to-Head</p>
          </div>
        </div>
        {h2h && (
          <div className="recap-anim-3">
            <PosterSplitBar
              leftLabel="Wins"
              leftValue={h2h[0]}
              rightLabel="Losses"
              rightValue={h2h[1]}
              leftClassName="bg-[#ccff00]"
              rightClassName="bg-black"
            />
          </div>
        )}
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function LoyaltyAwardPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "loyalty-award" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-feature recap-poster-panel recap-anim-stamp -rotate-1 p-4 text-center">
          <p className="font-display text-3xl font-black leading-none text-black">{page.partnerName}</p>
          <svg viewBox="0 0 120 4" className="mx-auto mt-2 h-1 w-24" aria-hidden="true" fill="none">
            <line
              x1="2"
              y1="2"
              x2="118"
              y2="2"
              stroke="#000"
              strokeWidth="2.5"
              strokeLinecap="round"
              pathLength={100}
              className="recap-anim-loyalty-line"
            />
          </svg>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="recap-poster-panel p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.sharePercent}%</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Of Your Games</p>
          </div>
          <div className="recap-poster-panel p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.gamesTogether}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Played Together</p>
          </div>
        </div>
        <div className="recap-anim-3">
          <PosterMeterBar label="Share of Your Games" percent={page.sharePercent} />
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function GlowUpPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "glow-up" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="mt-2 font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="recap-rating-caption font-mono">The Glow-Up · {page.netDeltaDupr}</p>
      <p className="mt-2 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <SparklineCard points={page.points} mode="glow-up" />
        <div className="recap-poster-panel recap-anim-2 grid grid-cols-3 divide-x-2 divide-black text-center">
          <div className="py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.startDupr}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Start</p>
          </div>
          <div className="py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.peakDupr}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Peak</p>
          </div>
          <div className="py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.endDupr}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Finish</p>
          </div>
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function ComebackArcPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "comeback-arc" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="mt-2 font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="recap-rating-caption font-mono">The Comeback Arc</p>
      <p className="mt-2 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <SparklineCard points={page.points} dotColor="#fde047" mode="comeback" />
        <div className="recap-poster-panel recap-anim-2 grid grid-cols-2 divide-x-2 divide-black text-center">
          <div className="py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.startDupr}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Start</p>
          </div>
          <div className="py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.endDupr}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Finish ({page.deltaDupr})</p>
          </div>
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function GroupCelebrityPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "group-celebrity" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 recap-anim-celeb-fan grid grid-cols-2 gap-2.5 text-center">
          <div className="recap-poster-panel p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.uniquePartners}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Partners</p>
          </div>
          <div className="recap-poster-panel p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.uniqueOpponents}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Opponents</p>
          </div>
        </div>
        <div className="recap-poster-panel recap-anim-2 p-4 text-center">
          <p className="font-mono text-[10px] font-black uppercase text-black">Most Familiar Face</p>
          <p className="mt-1 font-display text-2xl font-black text-black">{page.topPersonName}</p>
          <p className="mt-0.5 font-mono text-xs font-bold text-black">{page.topPersonMatches} matches</p>
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function DynamicDuoPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "dynamic-duo" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-feature recap-poster-panel recap-anim-stamp -rotate-1 p-4 text-center">
          <p className="font-mono text-[10px] font-black uppercase text-black">Group&apos;s Top Pairing</p>
          <p className="mt-1 font-display text-2xl font-black leading-tight text-black">{page.pairLabel}</p>
          <svg viewBox="0 0 120 10" className="mx-auto mt-1.5 h-2.5 w-24" aria-hidden="true" fill="none">
            <path
              d="M8 8 Q60 1 112 8"
              stroke="#000"
              strokeWidth="2.2"
              strokeLinecap="round"
              pathLength={100}
              className="recap-anim-duo-arc"
            />
          </svg>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="recap-poster-panel recap-anim-duo-left p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.gamesTogether}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Games Together</p>
          </div>
          <div className="recap-poster-panel recap-anim-duo-right p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.winRatePercent}%</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Combined Win %</p>
          </div>
        </div>
        <div className="recap-anim-3">
          <PosterMeterBar label="Combined Win Rate" percent={page.winRatePercent} showMidpoint />
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function UpsetOfTheSeasonPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "upset-of-the-season" }>;
  pageNumber: number;
}) {
  const scores = parseScorePair(page.scoreLine);
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-panel recap-anim-1 p-4 text-center">
          <p className="recap-anim-upset-winner font-display text-xl font-black text-black">
            {page.winnersLabel}
          </p>
          <p className="my-1 font-mono text-[10px] font-black uppercase text-neutral-500">defeated</p>
          <p className="font-display text-xl font-black text-black">{page.opponentsLabel}</p>
        </div>
        <div className="recap-poster-panel recap-anim-2 recap-anim-upset-gap grid grid-cols-2 divide-x-2 divide-black text-center text-black">
          <div className="py-2.5">
            <p className="font-display text-2xl font-black leading-none">{page.gapDupr}</p>
            <p className="mt-1 font-mono text-[10px] font-black uppercase">Rating Gap</p>
          </div>
          <div className="py-2.5">
            <p className="font-display text-2xl font-black leading-none">{page.scoreLine}</p>
            <p className="mt-1 font-mono text-[10px] font-black uppercase">Final</p>
          </div>
        </div>
        {scores && (
          <div className="recap-anim-3">
            <PosterSplitBar
              leftLabel="Winners"
              leftValue={Math.max(scores[0], scores[1])}
              rightLabel="Favorites"
              rightValue={Math.min(scores[0], scores[1])}
              leftClassName="bg-[#ccff00]"
              rightClassName="bg-black"
            />
          </div>
        )}
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function GroupVillainPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "group-villain" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-feature recap-poster-panel recap-anim-1 recap-anim-villain-tag -rotate-1 p-4 text-center">
          <p className="font-mono text-[10px] font-black uppercase text-black">Group Villain</p>
          <p className="mt-1 font-display text-3xl font-black leading-none text-black">{page.playerName}</p>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="recap-poster-panel p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.uniquePlayersDefeated}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Players Defeated</p>
          </div>
          <div className="recap-poster-panel p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.totalWins}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Total Wins</p>
          </div>
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

function PlotTwistPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "plot-twist" }>;
  pageNumber: number;
}) {
  const scores = parseScorePair(page.scoreLine);
  return (
    <div className="recap-paper recap-poster" data-recap-kind={page.kind} tabIndex={0} role="region" aria-label={page.label}>
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-poster-panel recap-anim-1 p-4 text-center">
          <p className="font-mono text-[10px] font-bold uppercase text-neutral-600">Unexpected Loss vs.</p>
          <p className="mt-1 font-display text-2xl font-black text-black">{page.opponentLabel}</p>
        </div>
        <div className="recap-poster-panel recap-anim-2 recap-perspective-sm grid grid-cols-2 divide-x-2 divide-black text-center text-black">
          <div className="py-2.5">
            <p className="font-display text-2xl font-black leading-none">{page.gapDupr}</p>
            <p className="mt-1 font-mono text-[10px] font-black uppercase">Favored By</p>
          </div>
          <div className="recap-anim-twist-tile py-2.5">
            <p className="font-display text-2xl font-black leading-none">{page.scoreLine}</p>
            <p className="mt-1 font-mono text-[10px] font-black uppercase">Final</p>
          </div>
        </div>
        {scores && (
          <div className="recap-anim-3">
            <PosterSplitBar
              leftLabel="You"
              leftValue={Math.min(scores[0], scores[1])}
              rightLabel="Opp"
              rightValue={Math.max(scores[0], scores[1])}
              leftClassName="bg-[#FFFDF7]"
              rightClassName="bg-black"
            />
          </div>
        )}
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

