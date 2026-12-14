"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { updateUiPreferencesAction } from "@/app/actions/player-account";
import { bouncingBallAnimation } from "@/components/recap/bouncing-ball-animation";
import { RecapLottie } from "@/components/recap/recap-lottie";
import { ChevronRightIcon } from "@/components/ui/icons";

export interface HomeRecapPortalProps {
  readonly year: number;
  readonly playerName: string;
  readonly children: ReactNode;
}

type PortalPhase = "portal" | "entering-recap" | "exiting-portal" | "home";

const ENTER_RECAP_MS = 200;
const EXIT_PORTAL_MS = 260;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
  );
}

/**
 * First-launch home screen transformation for an unseen Pickleball Recap.
 * Recedes the regular home screen and unfolds a centered Recap portal; once
 * opened or skipped, marks the recap year as seen and reveals the normal home.
 */
export function HomeRecapPortal({ year, playerName, children }: HomeRecapPortalProps) {
  const router = useRouter();
  const [phase, setPhase] = useState<PortalPhase>("portal");
  const markedSeenRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const markSeen = useCallback(() => {
    if (markedSeenRef.current) return;
    markedSeenRef.current = true;
    void updateUiPreferencesAction({ markRecapYearSeen: year }).catch(() => {
      // Non-blocking: navigation and dismissal stay responsive even if persistence fails.
    });
  }, [year]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, []);

  const handleOpenRecap = useCallback(() => {
    if (phase !== "portal") return;
    markSeen();
    if (prefersReducedMotion()) {
      router.push("/recap?from=home");
      return;
    }
    setPhase("entering-recap");
    timerRef.current = setTimeout(() => {
      router.push("/recap?from=home");
    }, ENTER_RECAP_MS);
  }, [markSeen, phase, router]);

  const handleSkipToHome = useCallback(() => {
    if (phase !== "portal") return;
    markSeen();
    if (prefersReducedMotion()) {
      setPhase("home");
      return;
    }
    setPhase("exiting-portal");
    timerRef.current = setTimeout(() => {
      setPhase("home");
    }, EXIT_PORTAL_MS);
  }, [markSeen, phase]);

  useEffect(() => {
    if (phase !== "portal") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleSkipToHome();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSkipToHome, phase]);

  if (phase === "home") {
    return <>{children}</>;
  }

  const isHomeInteractive = phase === "exiting-portal";

  return (
    <div className="home-recap-portal-shell relative min-h-full flex-1" data-portal-phase={phase}>
      {/* Regular home screen underneath — recedes on first launch and returns when skipped */}
      <div
        className="home-recap-portal-backdrop"
        data-portal-backdrop={phase}
        aria-hidden={!isHomeInteractive}
        inert={!isHomeInteractive || undefined}
      >
        {children}
      </div>

      {/* Centered Recap Portal */}
      <div
        className="home-recap-portal-stage relative z-10"
        data-portal-stage={phase}
      >
        <div className="relative w-full max-w-md">
          <div
            className="home-recap-portal-shockwave pointer-events-none absolute inset-0 rounded-3xl border-[3px] border-black"
            aria-hidden="true"
          />
          <section
            aria-labelledby="home-recap-portal-title"
            data-testid="home-recap-portal"
            className="home-recap-portal-card relative w-full rounded-3xl border-[3px] border-black bg-[#ccff00] p-6 sm:p-8 text-center"
          >
            <h1
              id="home-recap-portal-title"
              className="font-display text-5xl sm:text-6xl font-black uppercase tracking-tight leading-[0.88] text-black"
            >
              Pickleball
              <br />
              Recap <span className="sr-only">{year}</span>
            </h1>

            <div className="my-5 sm:my-6 rounded-2xl border-[2.5px] border-black bg-[#FFFDF7] px-5 py-6 relative overflow-hidden">
              <div
                className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-2 border-dashed border-black/20"
                aria-hidden="true"
              />
              <div className="relative flex flex-col items-center">
                <div className="h-14 w-14 flex items-center justify-center" aria-hidden="true">
                  <RecapLottie animationData={bouncingBallAnimation} className="h-14 w-14" />
                </div>
                <p
                  className="mt-1 font-display text-6xl sm:text-7xl font-black leading-none tracking-tight text-black"
                  aria-hidden="true"
                >
                  {year}
                </p>
                <p className="mt-3 text-sm sm:text-base font-bold text-neutral-900">
                  {playerName}&apos;s season is ready.
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleOpenRecap}
              disabled={phase !== "portal"}
              className="w-full py-4 px-6 rounded-2xl bg-black hover:bg-neutral-900 text-[#ccff00] font-display text-xl sm:text-2xl font-black uppercase tracking-wide border-2 border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all cursor-pointer disabled:opacity-80"
            >
              Open Your {year} Recap →
            </button>

            <button
              type="button"
              onClick={handleSkipToHome}
              disabled={phase !== "portal"}
              className="mt-3 inline-flex min-h-[44px] items-center justify-center px-4 py-2 text-sm font-bold text-black/80 hover:text-black underline underline-offset-4 cursor-pointer transition-colors"
            >
              Go to Home
            </button>
          </section>
        </div>
      </div>
    </div>
  );
}

/**
 * Persistent home screen entry card for accessing the Pickleball Recap
 * after the first-launch portal has been seen or dismissed.
 */
export function HomeRecapCard({ year }: { readonly year: number }) {
  return (
    <Link
      href="/recap?from=home"
      data-testid="home-recap-card"
      className="group flex items-center justify-between gap-4 rounded-2xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] px-5 py-4 shadow-[3px_3px_0px_0px_#000] hover:shadow-[4px_4px_0px_0px_#000] hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-all cursor-pointer"
    >
      <div className="min-w-0">
        <span className="block font-display text-2xl font-black uppercase leading-none text-black">
          Your {year} Recap
        </span>
        <span className="mt-1 block text-xs sm:text-sm font-bold text-neutral-900">
          Relive your matches, partners, and highlights.
        </span>
      </div>
      <ChevronRightIcon className="h-5 w-5 shrink-0 stroke-[2.5] text-black group-hover:translate-x-0.5 transition-transform" />
    </Link>
  );
}
