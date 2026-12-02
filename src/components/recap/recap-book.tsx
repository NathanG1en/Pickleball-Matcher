"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { AvatarContent } from "@/components/players/avatar-content";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import { clampRecapPage, getRecapLeafState } from "@/lib/recap/book";
import type { RecapChemistryPartner } from "@/lib/recap/recap-data";
import { formatSynergyPercent } from "@/lib/synergy/display";
import { useHydrated } from "@/lib/utils/hydration";
import { bouncingBallAnimation } from "./bouncing-ball-animation";
import { RecapLottie } from "./recap-lottie";

export interface RecapBookProps {
  readonly year: number;
  readonly playerName: string;
  readonly chemistryPartner: RecapChemistryPartner | null;
}

interface RecapPage {
  readonly key: string;
  readonly label: string;
  readonly content: ReactNode;
}

export function RecapBook({ year, playerName, chemistryPartner }: RecapBookProps) {
  const hydrated = useHydrated();
  const [current, setCurrent] = useState(0);

  const pages: readonly RecapPage[] = [
    { key: "cover", label: "Cover", content: <CoverPage year={year} playerName={playerName} /> },
    { key: "intro", label: "Page 1", content: <IntroPage year={year} /> },
    { key: "chemistry", label: "Page 2", content: <ChemistryPage partner={chemistryPartner} /> },
  ];
  const lastIndex = pages.length - 1;
  const goNext = () => setCurrent((index) => clampRecapPage(index + 1, pages.length));
  const goBack = () => setCurrent((index) => clampRecapPage(index - 1, pages.length));

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "ArrowRight") goNext();
    if (event.key === "ArrowLeft") goBack();
  };

  return (
    <div className="flex flex-col items-center gap-6" data-hydrated={hydrated ? "true" : undefined}>
      <div className="recap-stage w-full max-w-sm">
        <div
          role="region"
          aria-roledescription="book"
          aria-label={`${year} Pickleball Recap`}
          tabIndex={0}
          onKeyDown={onKeyDown}
          className="recap-book relative aspect-[3/4] w-full outline-none focus-visible:ring-4 focus-visible:ring-black/30 rounded-r-2xl"
        >
          {pages.map((page, index) => {
            const { flipped, zIndex } = getRecapLeafState(index, current, pages.length);
            return (
              <section
                key={page.key}
                aria-label={page.label}
                aria-hidden={index !== current}
                inert={index !== current}
                data-flipped={flipped ? "true" : undefined}
                data-current={index === current ? "true" : undefined}
                className="recap-leaf absolute inset-0"
                style={{ zIndex }}
              >
                {page.content}
              </section>
            );
          })}
        </div>
      </div>

      <nav aria-label="Recap pages" className="flex w-full max-w-sm items-center justify-between gap-3">
        <button
          type="button"
          onClick={goBack}
          disabled={current === 0}
          className="rounded-xl border-2 border-black bg-white px-4 py-2 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all disabled:opacity-40 disabled:shadow-none disabled:pointer-events-none"
        >
          Back
        </button>
        <p className="font-mono text-xs font-black uppercase text-neutral-700" aria-live="polite">
          {current === 0 ? "Cover" : `Page ${current} of ${lastIndex}`}
        </p>
        <button
          type="button"
          onClick={goNext}
          disabled={current === lastIndex}
          className="rounded-xl border-2 border-black bg-[#ccff00] px-4 py-2 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all disabled:opacity-40 disabled:shadow-none disabled:pointer-events-none"
        >
          {current === 0 ? "Open" : "Next"}
        </button>
      </nav>
    </div>
  );
}

function CoverPage({ year, playerName }: { year: number; playerName: string }) {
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

function IntroPage({ year }: { year: number }) {
  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-none text-black">Your {year} on court</h2>
      <p className="mt-4 text-sm font-bold leading-relaxed text-neutral-800">
        This page is a placeholder. Your sessions, wins and best moments from {year} will be told here.
      </p>
      <p className="mt-auto font-mono text-xs font-black uppercase text-neutral-500">1</p>
    </div>
  );
}

function ChemistryPage({ partner }: { partner: RecapChemistryPartner | null }) {
  return (
    <div className="recap-paper flex h-full flex-col rounded-r-2xl rounded-l-md border-2 border-black p-6">
      <h2 className="font-display text-3xl font-black uppercase leading-none text-black">
        Your highest chemistry partner
      </h2>
      {partner ? (
        <div className="recap-popup-scene mt-4 flex flex-1 flex-col items-center justify-center text-center">
          {/* A pop-up book flap: folds up out of the crease, then the avatar springs up on a paper strip. */}
          <div className="recap-popup-hinge flex flex-col items-center" data-testid="recap-popup">
            <div
              aria-hidden="true"
              className={`recap-popup-avatar relative z-10 flex h-20 w-20 items-center justify-center rounded-full border-2 border-black ${getAvatarBgClass(partner.name, partner.avatarColor)} font-display text-2xl font-black text-black`}
            >
              <AvatarContent name={partner.name} avatarIcon={partner.avatarIcon} iconClassName="h-9 w-9 text-black" />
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
              <p className="font-display text-3xl font-black uppercase leading-none text-black">{partner.name}</p>
              <p className="mt-1 font-mono text-sm font-bold text-neutral-700">@{partner.username}</p>
            </div>
          </div>
          <div aria-hidden="true" className="w-52 border-t-2 border-dashed border-black/40" />
          <p
            className={`recap-popup-tag relative mt-4 rounded-full border-2 border-black px-3.5 py-1 font-mono text-sm font-extrabold uppercase ${
              partner.synergyPercent > 0
                ? "bg-emerald-100 text-emerald-950"
                : partner.synergyPercent < 0
                  ? "bg-rose-100 text-rose-950"
                  : "bg-white text-black"
            }`}
          >
            {formatSynergyPercent(partner.synergyPercent)} Synergy
          </p>
          <p className="mt-2 text-xs font-bold text-neutral-700">
            {partner.matchesPlayed} {partner.matchesPlayed === 1 ? "match" : "matches"} together
          </p>
        </div>
      ) : (
        <p className="mt-4 text-sm font-bold leading-relaxed text-neutral-700">
          No chemistry partner yet. Play doubles with partners who have player accounts to find who you click with.
        </p>
      )}
      <p className="mt-auto font-mono text-xs font-black uppercase text-neutral-500">2</p>
    </div>
  );
}
