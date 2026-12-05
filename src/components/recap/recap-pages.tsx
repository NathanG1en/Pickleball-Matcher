"use client";

import { useState, type MouseEvent, type PointerEvent } from "react";
import { AvatarContent } from "@/components/players/avatar-content";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import type { RecapPageData } from "@/lib/recap/recap-engine";
import { formatSynergyPercent } from "@/lib/synergy/display";
import { bouncingBallAnimation } from "./bouncing-ball-animation";
import { RecapLottie } from "./recap-lottie";
import { RecapRally } from "./recap-rally";

export function CoverPage({ year, playerName }: { year: number; playerName: string }) {
  return (
    <div className="recap-cover flex h-full flex-col justify-between rounded-r-2xl rounded-l-md border-2 border-black bg-[#ccff00] p-6">
      <p className="font-subtitle text-xs font-extrabold text-black">{playerName}&apos;s</p>
      <div>
        <RecapLottie animationData={bouncingBallAnimation} className="mx-auto h-28 w-28" />
        <h1 className="mt-2 font-display text-5xl font-black uppercase leading-[0.9] text-black">
          Pickleball
          <br />
          Recap
        </h1>
      </div>
      <p className="font-display text-6xl font-black leading-none text-black">{year}</p>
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
  return <p className="mt-auto pt-2 font-mono text-xs font-black uppercase text-neutral-500">{pageNumber}</p>;
}

function YearIntroPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "year-intro" }>;
  pageNumber: number;
}) {
  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-3 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      {page.hasMatches ? (
        <div className="mt-5 flex min-h-0 flex-1 flex-col justify-center gap-3">
          <RecapRally />
          <div className="recap-anim-1 rounded-xl border-2 border-black bg-[#ccff00] px-4 py-3 text-center">
            <p className="font-display text-5xl font-black leading-none text-black">{page.totalMatches}</p>
            <p className="mt-1 font-mono text-xs font-black uppercase text-black">
              {page.totalMatches === 1 ? "Match Played" : "Matches Played"}
            </p>
          </div>

          <div className="recap-anim-2 grid grid-cols-3 divide-x-2 divide-black rounded-xl border-2 border-black bg-white text-center">
            <div className="recap-anim-score-left py-2.5">
              <p className="font-display text-2xl font-black leading-none text-black">{page.wins}</p>
              <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Wins</p>
            </div>
            <div className="recap-anim-score-right py-2.5">
              <p className="font-display text-2xl font-black leading-none text-black">{page.losses}</p>
              <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Losses</p>
            </div>
            <div className="py-2.5">
              <p className="font-display text-2xl font-black leading-none text-black">{page.winRatePercent}%</p>
              <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Win Rate</p>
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
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-xl border-2 border-black bg-white p-3">
          <div className="flex h-24 items-end gap-1" aria-hidden="true">
            {page.monthlyCounts.map((m, idx) => {
              const heightPct = m.count > 0 ? Math.max(14, Math.round((m.count / maxMonth) * 100)) : 6;
              return (
                <div key={m.month} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-20 w-full items-end">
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
                  <span className="font-mono text-[9px] font-bold text-neutral-600">{m.month[0]}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="recap-anim-2 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl border-2 border-black bg-white px-2 py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.activeWeeks}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Active Wks</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-white px-2 py-2.5">
            <p className="font-display text-xl font-black leading-none text-black">{page.avgMatchesPerWeek}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Matches / Wk</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-white px-2 py-2.5">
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
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-2xl font-black uppercase leading-none text-black">
        Your Pickleball Personality
      </h2>

      <div className="mt-4 flex flex-1 flex-col items-center justify-center text-center">
        <div className="recap-anim-stamp -rotate-2 rounded-2xl border-2 border-black bg-[#fde047] px-5 py-5">
          <p className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.archetype}</p>
          <p className="mt-2 font-subtitle text-xs font-extrabold text-neutral-900">{page.headline}</p>
        </div>

        <p className="recap-anim-2 mt-4 text-sm font-bold leading-snug text-neutral-800">{page.description}</p>

        {page.traits.length > 0 && (
          <div className="recap-anim-3 mt-3 flex flex-wrap justify-center gap-2">
            {page.traits.map((trait) => (
              <span
                key={trait}
                className="rounded-full border-2 border-black bg-white px-3 py-1 font-mono text-xs font-extrabold uppercase text-black"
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
  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 grid grid-cols-2 gap-2.5">
          <div className="relative rounded-xl border-2 border-black bg-white p-3 text-center">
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
          <div className="rounded-xl border-2 border-black bg-white p-3 text-center">
            <p className="font-display text-3xl font-black leading-none text-black">
              {page.avgPointDiff > 0 ? `+${page.avgPointDiff}` : page.avgPointDiff}
            </p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Avg Point Diff</p>
          </div>
        </div>

        {page.mostDominantWin && (
          <div className="recap-anim-2 relative rounded-xl border-2 border-black bg-[#ccff00] p-4 text-center">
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
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-none text-black">{page.headline}</h2>

      {hasPartner ? (
        <div className="recap-popup-scene mt-3 flex flex-1 flex-col items-center justify-center text-center">
          {/* A pop-up book flap: folds up out of the crease, then the avatar springs up on a paper strip. */}
          <div className="recap-popup-hinge flex flex-col items-center" data-testid="recap-popup">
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
            <div className="-mt-0.5 -rotate-2 rounded-xl border-2 border-black bg-white px-6 py-3">
              <p className="font-display text-3xl font-black uppercase leading-none text-black">{page.partnerName}</p>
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

          <p className="mt-2 text-xs font-bold text-neutral-700">
            {page.matchesTogether} {page.matchesTogether === 1 ? "match" : "matches"} together
          </p>

          {page.bestWinRatePartner && (
            <p className="mt-1.5 text-[11px] font-bold text-neutral-600">
              Highest win rate: {page.bestWinRatePartner.name} ({page.bestWinRatePartner.winRatePercent}% in{" "}
              {page.bestWinRatePartner.matchesTogether})
            </p>
          )}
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
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      <div className="mt-4 flex flex-1 flex-col items-center justify-center gap-3">
        <div className="flex w-full items-center justify-between gap-2 rounded-2xl border-2 border-black bg-white p-4">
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

        <p className="recap-anim-2 text-center font-display text-xl font-black uppercase text-black">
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
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      <div className="mt-3 flex flex-1 flex-col justify-center gap-2.5">
        <div className="recap-anim-1 rounded-xl border-2 border-black bg-white p-3.5">
          <div className="mb-2.5 flex items-end justify-center gap-4 border-b-2 border-black pb-2" aria-hidden="true">
            <div className="recap-anim-drop-short flex flex-col items-center gap-1">
              <span className="h-5 w-7 rounded-t border-2 border-black bg-[#ccff00]" />
              <span className="font-mono text-[9px] font-black uppercase text-black">{page.playerDupr}</span>
            </div>
            <div className="recap-anim-drop-tall flex flex-col items-center gap-1">
              <span className="h-10 w-7 rounded-t border-2 border-black bg-[#ff5d8f]" />
              <span className="font-mono text-[9px] font-black uppercase text-black">{page.opponentDupr}</span>
            </div>
          </div>

          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase text-neutral-600">Your Squad</p>
              <p className="truncate text-xs font-extrabold text-black">{page.playerSquadLabel}</p>
            </div>
            <span className="shrink-0 font-mono text-sm font-black text-black">{page.playerDupr} DUPR</span>
          </div>
          <div className="my-2 border-t-2 border-dashed border-black/20" />
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="font-mono text-[10px] font-bold uppercase text-neutral-600">Opponents</p>
              <p className="truncate text-xs font-extrabold text-black">{page.opponentSquadLabel}</p>
            </div>
            <span className="shrink-0 font-mono text-sm font-black text-black">{page.opponentDupr} DUPR</span>
          </div>
        </div>

        <div className="recap-anim-2 flex items-center justify-between rounded-xl border-2 border-black bg-[#ff5d8f] px-4 py-3 text-black">
          <div>
            <p className="font-mono text-[10px] font-black uppercase">Rating Gap</p>
            <p className="font-display text-2xl font-black leading-none">{page.gapDupr} DUPR</p>
          </div>
          <div className="text-right">
            <p className="font-mono text-[10px] font-black uppercase">Final</p>
            <p className="font-display text-2xl font-black leading-none">{page.scoreLine}</p>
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
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <div className="recap-anim-1 inline-block self-start rounded-full border-2 border-black bg-[#ccff00] px-3 py-0.5 font-mono text-xs font-black uppercase text-black">
        {page.arcTitle}
      </div>
      <h2 className="mt-2 font-display text-3xl font-black uppercase leading-[0.95] text-black">
        Your Rating Journey
      </h2>
      <p className="mt-2 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-xl border-2 border-black bg-white p-3">
          <svg viewBox={`0 0 ${width} ${height}`} className="h-20 w-full" aria-hidden="true">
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

        <div className="recap-anim-2 grid grid-cols-3 divide-x-2 divide-black rounded-xl border-2 border-black bg-white text-center">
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

function getGroupInitials(name: string): [string, string] {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length >= 2) {
    return [words[0][0]?.toUpperCase() ?? "P", words[1][0]?.toUpperCase() ?? "B"];
  }
  const clean = (words[0] ?? "PB").toUpperCase();
  return [clean[0] ?? "P", clean[1] ?? "B"];
}

function GroupIdentityPage({
  page,
  pageNumber,
}: {
  page: Extract<RecapPageData, { kind: "group-identity" }>;
  pageNumber: number;
}) {
  const [firstInitial, secondInitial] = getGroupInitials(page.topGroupName);

  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-2xl font-black uppercase leading-none text-black">Your Group Identity</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>

      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-2xl border-2 border-black bg-[#ccff00] p-4 text-center">
          <div className="mx-auto mb-2.5 flex w-14 flex-col items-center gap-0.5" aria-hidden="true">
            <div className="flex w-full gap-0.5">
              <span className="recap-anim-piece-tl flex h-7 flex-1 items-center justify-center rounded-tl-lg border-2 border-black bg-white font-display text-sm font-black text-black">
                {firstInitial}
              </span>
              <span className="recap-anim-piece-tr flex h-7 flex-1 items-center justify-center rounded-tr-lg border-2 border-black bg-[#fde047] font-display text-sm font-black text-black">
                {secondInitial}
              </span>
            </div>
            <span className="recap-anim-piece-b h-2 w-full rounded-b-md border-2 border-black bg-black" />
          </div>
          <p className="font-display text-2xl font-black uppercase leading-tight text-black">{page.topGroupName}</p>
          <p className="mt-2 inline-block rounded-full border-2 border-black bg-white px-3 py-0.5 font-mono text-xs font-extrabold uppercase text-black">
            {page.milestone}
          </p>
        </div>

        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.topGroupMatches}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Matches Here</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.topGroupWinRate}%</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Group Win Rate</p>
          </div>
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
  const [copied, setCopied] = useState(false);

  const stopBookGesture = (event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
  };

  const handleShare = async (event: MouseEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    try {
      if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
        await navigator.share({
          title: `${page.playerName}'s ${page.year} Pickleball Recap`,
          text: page.shareText,
        });
        return;
      }
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(page.shareText);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      // User cancelled share or clipboard unavailable
    }
  };

  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-none text-black">{page.headline}</h2>

      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 recap-perspective-sm relative overflow-hidden rounded-2xl border-2 border-black bg-white">
          <span
            aria-hidden="true"
            className="recap-anim-corner-fold pointer-events-none absolute right-0 top-0 z-10 h-4 w-4 rounded-bl-md border-b-2 border-l-2 border-black bg-[#fffdf7]"
          />
          <div className="border-b-2 border-black bg-[#ccff00] px-4 py-2.5">
            <p className="font-display text-lg font-black uppercase leading-none text-black">
              {page.playerName} · {page.year}
            </p>
            {page.archetype && <p className="mt-0.5 font-mono text-xs font-extrabold text-black">{page.archetype}</p>}
          </div>
          <div className="grid grid-cols-2 divide-x-2 divide-y-2 divide-black/15 text-center">
            <div className="p-3">
              <p className="font-display text-2xl font-black leading-none text-black">{page.totalMatches}</p>
              <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Matches</p>
            </div>
            <div className="p-3">
              <p className="font-display text-2xl font-black leading-none text-black">{page.winRatePercent}%</p>
              <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Win Rate</p>
            </div>
            <div className="p-3">
              <p className="truncate font-display text-base font-black leading-tight text-black">
                {page.topPartnerName ?? "Solo / Open"}
              </p>
              <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Top Partner</p>
            </div>
            <div className="p-3">
              <p className="truncate font-mono text-xs font-black leading-tight text-black">
                {page.ratingHighlight ?? "Unrated"}
              </p>
              <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Rating</p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onPointerDown={stopBookGesture}
          onClick={handleShare}
          className="recap-anim-2 w-full rounded-xl border-2 border-black bg-[#ccff00] px-4 py-2.5 text-sm font-black uppercase text-black shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all"
        >
          {copied ? "Copied to clipboard!" : "Share Recap"}
        </button>
      </div>

      <PageFooter pageNumber={pageNumber} />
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
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-2xl border-2 border-black bg-[#fde047] p-4 text-center">
          <div className="mb-2.5 flex items-center justify-center gap-1" aria-hidden="true">
            <span className="recap-anim-tangle-left rounded-full border-2 border-black bg-white px-2.5 py-0.5 font-mono text-[10px] font-black uppercase text-black">
              YOU
            </span>
            <svg viewBox="0 0 36 14" className="recap-anim-tangle-link h-3.5 w-9" fill="none">
              <path
                d="M2 7 C8 1, 14 13, 18 7 C22 1, 28 13, 34 7"
                stroke="#000"
                strokeWidth="2.2"
                strokeLinecap="round"
              />
            </svg>
            <span className="recap-anim-tangle-right max-w-[110px] truncate rounded-full border-2 border-black bg-white px-2.5 py-0.5 font-mono text-[10px] font-black uppercase text-black">
              {page.partnerName}
            </span>
          </div>
          <p className="font-display text-3xl font-black uppercase leading-none text-black">{page.partnerName}</p>
          <p className="mt-1.5 font-mono text-xs font-black uppercase text-black">{page.sharePercent}% of all matches</p>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.gamesTogether}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Games Together</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.winRatePercent}%</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Win Rate</p>
          </div>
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
  const rivalInitial = page.opponentName.trim()[0]?.toUpperCase() ?? "?";

  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-2xl border-2 border-black bg-white p-4 text-center">
          <div className="mb-2.5 flex items-center justify-center gap-2" aria-hidden="true">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-[#ccff00] font-mono text-[10px] font-black text-black">
              YOU
            </span>
            <svg viewBox="0 0 80 12" className="h-3 w-20" fill="none">
              <line
                x1="2"
                y1="6"
                x2="66"
                y2="6"
                stroke="#000"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeDasharray="6 4"
                pathLength={100}
                className="recap-anim-dash-draw"
              />
            </svg>
            <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-[#ff5d8f] font-display text-sm font-black text-black">
              {rivalInitial}
            </span>
          </div>
          <p className="font-mono text-[10px] font-bold uppercase text-neutral-600">Still Undefeated Against You</p>
          <p className="mt-1 font-display text-3xl font-black uppercase leading-none text-black">{page.opponentName}</p>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.attempts}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Attempts</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-[#ff5d8f] p-3">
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
  const stopCount = Math.min(3, Math.max(1, page.revengeWinsCount));

  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-2xl border-2 border-black bg-[#ccff00] p-4 text-center">
          <div className="mb-2.5 flex items-center justify-center gap-2" aria-hidden="true">
            {Array.from({ length: stopCount }).map((_, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span
                  className="recap-anim-route-step flex h-6 w-6 items-center justify-center rounded-full border-2 border-black bg-white font-mono text-[10px] font-black text-black"
                  style={{ ["--recap-step-delay" as string]: `${240 + idx * 50}ms` }}
                >
                  W
                </span>
                <span className="h-0.5 w-3 bg-black" />
              </div>
            ))}
            <span
              className="recap-anim-route-step flex h-6 w-9 items-center justify-center rounded border-2 border-black bg-black font-mono text-[9px] font-black uppercase text-[#ccff00]"
              style={{ ["--recap-step-delay" as string]: `${240 + stopCount * 50}ms` }}
            >
              CRT
            </span>
          </div>
          <p className="font-display text-4xl font-black leading-none text-black">{page.revengeWinsCount}</p>
          <p className="mt-1 font-mono text-xs font-black uppercase text-black">
            {page.revengeWinsCount === 1 ? "Revenge Win" : "Revenge Wins"}
          </p>
        </div>
        <div className="recap-anim-2 rounded-xl border-2 border-black bg-white p-4 text-center">
          <p className="font-mono text-[10px] font-bold uppercase text-neutral-600">Sweetest Rematch</p>
          <p className="mt-1 font-display text-2xl font-black uppercase text-black">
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
  const partnerInitial = page.partnerName.trim()[0]?.toUpperCase() ?? "P";

  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-2xl border-2 border-black bg-[#ccff00] p-4 text-center">
          <div className="mb-2 flex items-center justify-center" aria-hidden="true">
            <span className="recap-anim-couple-left flex h-9 w-9 items-center justify-center rounded-full border-2 border-black bg-white font-mono text-[10px] font-black text-black">
              YOU
            </span>
            <span className="recap-anim-couple-right -ml-2 flex h-9 w-9 items-center justify-center rounded-full border-2 border-black bg-[#fde047] font-display text-sm font-black text-black">
              {partnerInitial}
            </span>
          </div>
          <p className="font-display text-3xl font-black uppercase leading-none text-black">You &amp; {page.partnerName}</p>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.winRatePercent}%</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Win Rate</p>
          </div>
          <div className="recap-anim-scale-settle rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.gamesTogether}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Games Together</p>
          </div>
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
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-2xl border-2 border-black bg-[#ccff00] p-4 text-center">
          <div className="mb-2 flex flex-col items-center" aria-hidden="true">
            <svg viewBox="0 0 24 14" className="recap-anim-crown mb-0.5 h-3.5 w-6" fill="#fde047" stroke="#000" strokeWidth="2">
              <path d="M2 12 L4 3 L9 8 L12 2 L15 8 L20 3 L22 12 Z" strokeLinejoin="round" />
            </svg>
            <div className="flex items-center gap-1.5">
              <span className="recap-anim-audience h-2.5 w-2.5 rounded-full border border-black bg-white" />
              <span className="recap-anim-audience h-3 w-3 rounded-full border border-black bg-[#fde047]" />
              <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-white font-mono text-[10px] font-black text-black">
                YOU
              </span>
              <span className="recap-anim-audience h-3 w-3 rounded-full border border-black bg-[#fde047]" />
              <span className="recap-anim-audience h-2.5 w-2.5 rounded-full border border-black bg-white" />
            </div>
          </div>
          <p className="font-display text-5xl font-black leading-none text-black">{page.groupCoveragePercent}%</p>
          <p className="mt-1 font-mono text-xs font-black uppercase text-black">Of Your Group Played With</p>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.uniquePartners}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Unique Partners</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-2xl font-black leading-none text-black">{page.uniqueOpponents}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Unique Opponents</p>
          </div>
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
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
  const days = ["M", "T", "W", "T", "F", "S", "S"];

  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-xl border-2 border-black bg-white px-3 py-2.5" aria-hidden="true">
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {days.map((day, idx) => (
              <div key={`${day}-${idx}`} className="flex flex-col items-center gap-1">
                <span className="font-mono text-[9px] font-bold text-neutral-500">{day}</span>
                <span
                  className="recap-anim-cal-dot h-4 w-4 rounded-full border-2 border-black bg-[#ccff00]"
                  style={{ ["--recap-dot-delay" as string]: `${240 + idx * 35}ms` }}
                />
              </div>
            ))}
          </div>
        </div>
        <div className="recap-anim-1 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border-2 border-black bg-[#fde047] p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.maxGamesInWeek}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-black">Best Week</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-[#ccff00] p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.maxGamesInDay}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-black">Best Day</p>
          </div>
        </div>
        <div className="recap-anim-2 rounded-xl border-2 border-black bg-white p-3 text-center">
          <p className="font-display text-3xl font-black leading-none text-black">{page.activeDays}</p>
          <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Total Active Playing Days</p>
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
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
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.closeWins}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Close Wins</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.closeWinRatePercent}%</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Clutch Rate</p>
          </div>
        </div>
        <div className="recap-anim-2 relative rounded-xl border-2 border-black bg-[#ccff00] p-4 text-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 120 56"
            className="pointer-events-none absolute inset-0 m-auto h-[84%] w-[60%]"
            fill="none"
          >
            <path
              d="M14 6 H106 V26 C106 40 60 50 60 50 C60 50 14 40 14 26 Z"
              stroke="#000"
              strokeWidth="2.5"
              strokeLinejoin="round"
              pathLength={100}
              className="recap-anim-shield opacity-25"
            />
          </svg>
          <p className="relative font-mono text-[10px] font-black uppercase text-black">Closest Victory</p>
          <p className="relative mt-1 font-display text-4xl font-black leading-none text-black">
            {page.closestVictoryScore}
          </p>
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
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
  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-xl border-2 border-black bg-white p-4 text-center">
          <p className="font-display text-4xl font-black leading-none text-black">{page.narrowLosses}</p>
          <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Narrow Losses</p>
        </div>
        <div className="recap-anim-2 rounded-xl border-2 border-black bg-[#fde047] p-4 text-center">
          <div className="mx-auto mb-2.5 flex max-w-[200px] items-center gap-1.5" aria-hidden="true">
            <div className="relative h-3 flex-1 overflow-hidden rounded-full border-2 border-black bg-white">
              <span className="recap-anim-almost-marker block h-full w-[86%] rounded-full bg-black" />
            </div>
            <span className="h-4 w-0.5 bg-black" />
          </div>
          <p className="font-mono text-[10px] font-black uppercase text-black">Closest Loss</p>
          <p className="mt-1 font-display text-3xl font-black leading-none text-black">{page.closestLossScore}</p>
          <p className="mt-1 text-xs font-bold text-black">vs. {page.closestLossOpponent}</p>
        </div>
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
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-2xl border-2 border-black bg-[#ff5d8f] p-4 text-center">
          <div
            aria-hidden="true"
            className="recap-anim-menace-tilt mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-full border-2 border-black bg-[#ccff00] font-mono text-xs font-black text-black"
          >
            YOU
          </div>
          <p className="font-display text-5xl font-black leading-none text-black">{page.uniqueOpponentsDefeated}</p>
          <p className="mt-1 font-mono text-xs font-black uppercase text-black">Different Opponents Defeated</p>
        </div>
        <div className="recap-anim-2 rounded-xl border-2 border-black bg-white p-3 text-center">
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
  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 recap-perspective-sm rounded-2xl border-2 border-black bg-white p-4 text-center">
          <div className="relative mx-auto mb-2.5 h-7 w-28" aria-hidden="true">
            <span className="recap-anim-flip-ghost-1 absolute inset-0 flex items-center justify-center rounded-lg border-2 border-black bg-[#fde047] font-mono text-[10px] font-black uppercase text-black">
              Round 1
            </span>
            <span className="recap-anim-flip-ghost-2 absolute inset-0 flex items-center justify-center rounded-lg border-2 border-black bg-[#ff5d8f] font-mono text-[10px] font-black uppercase text-black">
              Round 2
            </span>
            <span className="recap-anim-flip-target absolute inset-0 flex items-center justify-center rounded-lg border-2 border-black bg-[#ccff00] font-mono text-[10px] font-black uppercase text-black">
              Rematch ×{page.matchesCount}
            </span>
          </div>
          <p className="font-mono text-[10px] font-bold uppercase text-neutral-600">Most Repeated Matchup</p>
          <p className="mt-1 font-display text-3xl font-black uppercase text-black">{page.opponentName}</p>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border-2 border-black bg-[#ccff00] p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.matchesCount}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-black">Matches</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.recordLabel}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Head-to-Head</p>
          </div>
        </div>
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
  const partnerInitial = page.partnerName.trim()[0]?.toUpperCase() ?? "P";

  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-2xl border-2 border-black bg-[#ccff00] p-4 text-center">
          <div className="mb-2 flex items-center justify-center gap-2" aria-hidden="true">
            <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-white font-mono text-[10px] font-black text-black">
              YOU
            </span>
            <svg viewBox="0 0 64 8" className="h-2 w-16" fill="none">
              <line
                x1="2"
                y1="4"
                x2="62"
                y2="4"
                stroke="#000"
                strokeWidth="3"
                strokeLinecap="round"
                pathLength={100}
                className="recap-anim-loyalty-line"
              />
            </svg>
            <span className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-[#fde047] font-display text-sm font-black text-black">
              {partnerInitial}
            </span>
          </div>
          <p className="font-display text-3xl font-black uppercase leading-none text-black">{page.partnerName}</p>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.sharePercent}%</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Of Your Games</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.gamesTogether}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Played Together</p>
          </div>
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
  const min = Math.min(...page.points);
  const max = Math.max(...page.points);
  const span = Math.max(1, max - min);
  const width = 240;
  const height = 76;
  const pad = 8;
  const coords = page.points.map((val, idx) => {
    const x = page.points.length === 1 ? width / 2 : pad + (idx / (page.points.length - 1)) * (width - pad * 2);
    const y = height - pad - ((val - min) / span) * (height - pad * 2);
    return { x, y };
  });
  const polylinePoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(" ");
  const firstCoord = coords[0];
  const lastCoord = coords[coords.length - 1];
  const glowDy = firstCoord && lastCoord ? Math.max(12, Math.round(firstCoord.y - lastCoord.y)) : 24;

  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <div className="recap-anim-1 inline-block self-start rounded-full border-2 border-black bg-[#ccff00] px-3 py-0.5 font-mono text-xs font-black uppercase text-black">
        The Glow-Up · {page.netDeltaDupr}
      </div>
      <h2 className="mt-2 font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-xl border-2 border-black bg-white p-3">
          <svg viewBox={`0 0 ${width} ${height}`} className="h-20 w-full" aria-hidden="true">
            <polyline
              fill="none"
              stroke="#000"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={polylinePoints}
            />
            {lastCoord && (
              <circle
                className="recap-anim-glow-marker"
                style={{ ["--recap-glow-dy" as string]: `${glowDy}px` }}
                cx={lastCoord.x}
                cy={lastCoord.y}
                r="5.5"
                fill="#ccff00"
                stroke="#000"
                strokeWidth="2.5"
              />
            )}
          </svg>
        </div>
        <div className="recap-anim-2 grid grid-cols-3 divide-x-2 divide-black rounded-xl border-2 border-black bg-white text-center">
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
  const min = Math.min(...page.points);
  const max = Math.max(...page.points);
  const span = Math.max(1, max - min);
  const width = 240;
  const height = 76;
  const pad = 8;
  const coords = page.points.map((val, idx) => {
    const x = page.points.length === 1 ? width / 2 : pad + (idx / (page.points.length - 1)) * (width - pad * 2);
    const y = height - pad - ((val - min) / span) * (height - pad * 2);
    return { x, y };
  });

  let troughIdx = 0;
  for (let i = 1; i < page.points.length; i++) {
    if (page.points[i] < page.points[troughIdx]) troughIdx = i;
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
  const lastCoord = coords[coords.length - 1];

  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <div className="recap-anim-1 inline-block self-start rounded-full border-2 border-black bg-[#fde047] px-3 py-0.5 font-mono text-xs font-black uppercase text-black">
        The Comeback Arc
      </div>
      <h2 className="mt-2 font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-xl border-2 border-black bg-white p-3">
          <svg viewBox={`0 0 ${width} ${height}`} className="h-20 w-full" aria-hidden="true">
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
            {lastCoord && (
              <circle cx={lastCoord.x} cy={lastCoord.y} r="5" fill="#fde047" stroke="#000" strokeWidth="2.5" />
            )}
          </svg>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 divide-x-2 divide-black rounded-xl border-2 border-black bg-white text-center">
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
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 flex items-center justify-center -space-x-2" aria-hidden="true">
          <span className="recap-anim-celeb-fan h-7 w-7 rounded-full border-2 border-black bg-[#fde047]" />
          <span className="recap-anim-celeb-fan h-7 w-7 rounded-full border-2 border-black bg-white" />
          <span className="relative z-10 flex h-9 w-9 items-center justify-center rounded-full border-2 border-black bg-[#ccff00] font-mono text-[10px] font-black text-black">
            YOU
          </span>
          <span className="recap-anim-celeb-fan h-7 w-7 rounded-full border-2 border-black bg-white" />
          <span className="recap-anim-celeb-fan h-7 w-7 rounded-full border-2 border-black bg-[#ff5d8f]" />
        </div>
        <div className="recap-anim-1 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.uniquePartners}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Partners</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.uniqueOpponents}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Opponents</p>
          </div>
        </div>
        <div className="recap-anim-2 rounded-xl border-2 border-black bg-[#ccff00] p-4 text-center">
          <p className="font-mono text-[10px] font-black uppercase text-black">Most Familiar Face</p>
          <p className="mt-1 font-display text-2xl font-black uppercase text-black">{page.topPersonName}</p>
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
  const parts = page.pairLabel.split(/\s*[&+]\s*/);
  const firstInitial = parts[0]?.trim()[0]?.toUpperCase() ?? "A";
  const secondInitial = parts[1]?.trim()[0]?.toUpperCase() ?? "B";

  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-2xl border-2 border-black bg-[#ccff00] p-4 text-center">
          <div className="mx-auto mb-2 flex w-28 flex-col items-center" aria-hidden="true">
            <svg viewBox="0 0 80 18" className="h-4 w-20" fill="none">
              <path
                d="M12 16 Q40 2 68 16"
                stroke="#000"
                strokeWidth="2.5"
                strokeLinecap="round"
                pathLength={100}
                className="recap-anim-duo-arc"
              />
            </svg>
            <div className="-mt-1 flex items-center justify-center gap-3">
              <span className="recap-anim-duo-left flex h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-white font-display text-sm font-black text-black">
                {firstInitial}
              </span>
              <span className="recap-anim-duo-right flex h-8 w-8 items-center justify-center rounded-full border-2 border-black bg-[#fde047] font-display text-sm font-black text-black">
                {secondInitial}
              </span>
            </div>
          </div>
          <p className="font-mono text-[10px] font-black uppercase text-black">Group&apos;s Top Pairing</p>
          <p className="mt-1 font-display text-2xl font-black uppercase leading-tight text-black">{page.pairLabel}</p>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.gamesTogether}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Games Together</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.winRatePercent}%</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Combined Win %</p>
          </div>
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
  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-xl border-2 border-black bg-white p-4 text-center">
          <div className="mb-2 flex items-center justify-center gap-2" aria-hidden="true">
            <span className="recap-anim-upset-winner rounded-full border-2 border-black bg-[#ccff00] px-2.5 py-0.5 font-mono text-[10px] font-black uppercase text-black">
              Winner ↑
            </span>
            <span className="recap-anim-upset-gap rounded-full border-2 border-black bg-[#ff5d8f] px-2.5 py-0.5 font-mono text-[10px] font-black uppercase text-black">
              {page.gapDupr} Gap
            </span>
          </div>
          <p className="font-display text-xl font-black uppercase text-black">{page.winnersLabel}</p>
          <p className="my-1 font-mono text-[10px] font-black uppercase text-neutral-500">defeated</p>
          <p className="font-display text-xl font-black uppercase text-black">{page.opponentsLabel}</p>
        </div>
        <div className="recap-anim-2 flex items-center justify-between rounded-xl border-2 border-black bg-[#ff5d8f] px-4 py-3 text-black">
          <div>
            <p className="font-mono text-[10px] font-black uppercase">Rating Gap</p>
            <p className="font-display text-2xl font-black leading-none">{page.gapDupr} DUPR</p>
          </div>
          <div className="text-right">
            <p className="font-mono text-[10px] font-black uppercase">Final</p>
            <p className="font-display text-2xl font-black leading-none">{page.scoreLine}</p>
          </div>
        </div>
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
  const initial = page.playerName.trim()[0]?.toUpperCase() ?? "V";

  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-2xl border-2 border-black bg-[#ff5d8f] p-4 text-center">
          <div className="mb-2 flex items-center justify-center gap-2" aria-hidden="true">
            <span className="flex h-9 w-9 items-center justify-center rounded-full border-2 border-black bg-white font-display text-base font-black text-black">
              {initial}
            </span>
            <span className="recap-anim-villain-tag rounded-full border-2 border-black bg-black px-2.5 py-0.5 font-mono text-[10px] font-black uppercase text-[#ff5d8f]">
              Most Losses
            </span>
          </div>
          <p className="font-mono text-[10px] font-black uppercase text-black">Group Villain</p>
          <p className="mt-1 font-display text-3xl font-black uppercase leading-none text-black">{page.playerName}</p>
        </div>
        <div className="recap-anim-2 grid grid-cols-2 gap-2.5 text-center">
          <div className="rounded-xl border-2 border-black bg-white p-3">
            <p className="font-display text-3xl font-black leading-none text-black">{page.uniquePlayersDefeated}</p>
            <p className="mt-1 font-mono text-[10px] font-bold uppercase text-neutral-600">Players Defeated</p>
          </div>
          <div className="rounded-xl border-2 border-black bg-white p-3">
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
  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-[0.95] text-black">{page.headline}</h2>
      <p className="mt-2.5 text-sm font-bold leading-snug text-neutral-800">{page.subtitle}</p>
      <div className="mt-4 flex flex-1 flex-col justify-center gap-3">
        <div className="recap-anim-1 rounded-xl border-2 border-black bg-white p-4 text-center">
          <p className="font-mono text-[10px] font-bold uppercase text-neutral-600">Unexpected Loss vs.</p>
          <p className="mt-1 font-display text-2xl font-black uppercase text-black">{page.opponentLabel}</p>
        </div>
        <div className="recap-anim-2 recap-perspective-sm flex items-center justify-between rounded-xl border-2 border-black bg-[#fde047] px-4 py-3 text-black">
          <div>
            <p className="font-mono text-[10px] font-black uppercase">Favored By</p>
            <p className="font-display text-2xl font-black leading-none">{page.gapDupr} DUPR</p>
          </div>
          <div className="recap-anim-twist-tile rounded-lg border-2 border-black bg-white px-3 py-1.5 text-right">
            <p className="font-mono text-[10px] font-black uppercase">Final</p>
            <p className="font-display text-2xl font-black leading-none">{page.scoreLine}</p>
          </div>
        </div>
      </div>
      <PageFooter pageNumber={pageNumber} />
    </div>
  );
}

