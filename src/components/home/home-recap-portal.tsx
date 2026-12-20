"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { updateUiPreferencesAction } from "@/app/actions/player-account";
import { bouncingBallAnimation } from "@/components/recap/bouncing-ball-animation";
import {
  evaluatePortalCardPose,
  PORTAL_SLAM_DELAY_MS,
  PORTAL_SLAM_TOTAL_FRAMES,
  portalSlamBurstAnimation,
} from "@/components/recap/portal-slam-animation";
import { preloadRecapLottie, RecapLottie } from "@/components/recap/recap-lottie";
import { ChevronRightIcon } from "@/components/ui/icons";
import { useDialogFocusTrap } from "@/components/ui/use-dialog-focus-trap";

export interface HomeRecapPortalProps {
  readonly year: number;
  readonly playerName: string;
  readonly persistSeen?: boolean;
  readonly children: ReactNode;
}

type PortalPhase = "waiting" | "slamming" | "settled" | "entering-recap" | "exiting-portal" | "home";

const ENTER_RECAP_MS = 180;
const EXIT_PORTAL_MS = 220;
const SLAM_FALLBACK_MS = 950;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false)
  );
}

/**
 * First-launch Pickleball Recap portal over the visible home screen.
 * Shows the untouched home page for 500ms, then slams the Recap portal in from
 * the top-left driven by `lottie-web` with speed streaks, impact starburst, and
 * a court-smashing pickleball Lottie animation.
 */
export function HomeRecapPortal({
  year,
  playerName,
  persistSeen = true,
  children,
}: HomeRecapPortalProps) {
  const router = useRouter();
  const [phase, setPhase] = useState<PortalPhase>("waiting");
  const cardMotionRef = useRef<HTMLDivElement>(null);
  const markedSeenRef = useRef(false);
  const navTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const slamFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const markSeen = useCallback(() => {
    if (!persistSeen || markedSeenRef.current) return;
    markedSeenRef.current = true;
    void updateUiPreferencesAction({ markRecapYearSeen: year }).catch(() => {
      // Non-blocking: navigation and dismissal stay responsive even if persistence fails.
    });
  }, [persistSeen, year]);

  // Preload lottie-web at t=0ms and hold the regular home screen for 500ms before slamming in.
  useEffect(() => {
    void preloadRecapLottie();

    const reduced = prefersReducedMotion();
    const delayTimer = setTimeout(
      () => {
        if (reduced) {
          setPhase("settled");
          return;
        }
        const initialPose = evaluatePortalCardPose(0);
        if (cardMotionRef.current) {
          cardMotionRef.current.style.opacity = String(initialPose.opacity);
          cardMotionRef.current.style.transform = initialPose.transform;
        }
        setPhase("slamming");
        slamFallbackRef.current = setTimeout(() => {
          if (cardMotionRef.current) {
            cardMotionRef.current.style.opacity = "1";
            cardMotionRef.current.style.transform = "none";
          }
          setPhase((current) => (current === "slamming" ? "settled" : current));
        }, SLAM_FALLBACK_MS);
      },
      reduced ? 0 : PORTAL_SLAM_DELAY_MS,
    );

    return () => {
      clearTimeout(delayTimer);
      if (slamFallbackRef.current !== null) clearTimeout(slamFallbackRef.current);
      if (navTimerRef.current !== null) clearTimeout(navTimerRef.current);
    };
  }, []);

  const handleLottieFrame = useCallback((frame: number) => {
    const el = cardMotionRef.current;
    if (!el) return;
    const pose = evaluatePortalCardPose(frame);
    el.style.opacity = String(pose.opacity);
    el.style.transform = pose.transform;
  }, []);

  const handleLottieComplete = useCallback(() => {
    if (slamFallbackRef.current !== null) {
      clearTimeout(slamFallbackRef.current);
      slamFallbackRef.current = null;
    }
    if (cardMotionRef.current) {
      cardMotionRef.current.style.opacity = "1";
      cardMotionRef.current.style.transform = "none";
    }
    setPhase((current) => (current === "slamming" ? "settled" : current));
  }, []);

  const isInteractive = phase === "slamming" || phase === "settled";

  const handleOpenRecap = useCallback(() => {
    if (!isInteractive) return;
    markSeen();
    if (prefersReducedMotion()) {
      router.push("/recap?from=home");
      return;
    }
    if (cardMotionRef.current) {
      cardMotionRef.current.style.opacity = "";
      cardMotionRef.current.style.transform = "";
    }
    setPhase("entering-recap");
    navTimerRef.current = setTimeout(() => {
      router.push("/recap?from=home");
    }, ENTER_RECAP_MS);
  }, [isInteractive, markSeen, router]);

  const handleSkipToHome = useCallback(() => {
    if (!isInteractive) return;
    markSeen();
    if (prefersReducedMotion()) {
      setPhase("home");
      return;
    }
    if (cardMotionRef.current) {
      cardMotionRef.current.style.opacity = "";
      cardMotionRef.current.style.transform = "";
    }
    setPhase("exiting-portal");
    navTimerRef.current = setTimeout(() => {
      setPhase("home");
    }, EXIT_PORTAL_MS);
  }, [isInteractive, markSeen]);

  useEffect(() => {
    if (!isInteractive) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        handleSkipToHome();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleSkipToHome, isInteractive]);

  const portalDialogRef = useRef<HTMLElement>(null);
  const isBlockingHome = phase === "slamming" || phase === "settled" || phase === "entering-recap";
  useDialogFocusTrap(portalDialogRef, isBlockingHome);

  if (phase === "home") {
    return <>{children}</>;
  }

  const showLottie = phase !== "waiting";
  const initialHiddenStyle =
    phase === "waiting"
      ? ({ opacity: 0, pointerEvents: "none" } as const)
      : undefined;
  const initialSlamPose = phase === "slamming" ? evaluatePortalCardPose(0) : null;

  return (
    <div className="relative min-h-full flex-1" data-portal-phase={phase}>
      {/* Regular home page stays 100% visible underneath */}
      <div
        data-portal-home="visible"
        aria-hidden={isBlockingHome || undefined}
        inert={isBlockingHome || undefined}
      >
        {children}
      </div>

      {/* Portal overlay — invisible for the first 500ms, then slams in from the top-left */}
      <div
        className="home-recap-portal-overlay fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 overflow-hidden"
        data-portal-overlay={phase}
        style={initialHiddenStyle}
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            handleSkipToHome();
          }
        }}
      >
        <div className="relative w-full max-w-md">
          {/* Outer Lottie: top-left speed streaks + radial slam starburst around the card */}
          {showLottie && (
            <div
              className="pointer-events-none absolute -inset-16 sm:-inset-20 flex items-center justify-center"
              aria-hidden="true"
            >
              <RecapLottie
                animationData={portalSlamBurstAnimation}
                loop={false}
                reducedMotionFrame={PORTAL_SLAM_TOTAL_FRAMES - 1}
                onEnterFrame={handleLottieFrame}
                onComplete={handleLottieComplete}
                className="h-full w-full"
              />
            </div>
          )}

          {/* Portal card driven frame-by-frame from the top-left by Lottie */}
          <div
            ref={cardMotionRef}
            className="home-recap-portal-motion will-change-transform"
            data-portal-card={phase}
            style={
              initialSlamPose
                ? { opacity: initialSlamPose.opacity, transform: initialSlamPose.transform }
                : undefined
            }
          >
            <section
              ref={portalDialogRef}
              tabIndex={-1}
              role="dialog"
              aria-modal="true"
              aria-labelledby="home-recap-portal-title"
              data-testid="home-recap-portal"
              className="relative w-full rounded-3xl border-[3px] border-black bg-[#ccff00] p-6 sm:p-8 text-center focus:outline-none"
            >
              <h2
                id="home-recap-portal-title"
                className="font-display text-5xl sm:text-6xl font-black uppercase tracking-tight leading-[0.88] text-black"
              >
                Pickleball
                <br />
                Recap <span className="sr-only">{year}</span>
              </h2>

              <div className="my-5 sm:my-6 rounded-2xl border-[2.5px] border-black bg-[#FFFDF7] px-5 py-6 relative overflow-hidden">
                <div
                  className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 border-t-2 border-dashed border-black/20"
                  aria-hidden="true"
                />
                <div className="relative flex flex-col items-center">
                  <div className="h-14 w-14 flex items-center justify-center" aria-hidden="true">
                    {showLottie && (
                      <RecapLottie animationData={bouncingBallAnimation} className="h-14 w-14" />
                    )}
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
                disabled={!isInteractive}
                className="w-full py-4 px-6 rounded-2xl bg-black hover:bg-neutral-900 text-[#ccff00] font-display text-xl sm:text-2xl font-black uppercase tracking-wide border-2 border-black shadow-[3px_3px_0px_0px_rgba(0,0,0,0.3)] hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer disabled:opacity-80"
              >
                Open Your {year} Recap →
              </button>

              <button
                type="button"
                onClick={handleSkipToHome}
                disabled={!isInteractive}
                className="mt-3 inline-flex min-h-[44px] items-center justify-center px-4 py-2 text-sm font-bold text-black/80 hover:text-black underline underline-offset-4 cursor-pointer transition-colors"
              >
                Go to Home
              </button>
            </section>
          </div>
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
      className="group flex items-center justify-between gap-4 rounded-2xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] px-5 py-4 shadow-[3px_3px_0px_0px_#000] hover:shadow-[4px_4px_0px_0px_#000] hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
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
