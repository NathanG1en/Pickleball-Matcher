"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { updateUiPreferencesAction } from "@/app/actions/player-account";
import {
  DEFAULT_UI_PREFERENCES,
  readLocalUiPreferences,
  writeLocalUiPreferences,
  type OnboardingPageKey,
  type OnboardingStatus,
} from "@/lib/preferences/ui-preferences";
import {
  computeTourPopoverLayout,
  ONBOARDING_PAGE_STEPS,
  resolveOnboardingPageKey,
  START_ONBOARDING_TOUR_EVENT,
  type OnboardingStep,
  type TourPopoverLayout,
  type TourRect,
} from "@/lib/onboarding/tutorial-steps";
import { XIcon } from "@/components/ui/icons";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function findVisibleTarget(selectors: readonly string[]): HTMLElement | null {
  if (typeof document === "undefined" || !selectors.length) return null;
  for (const selector of selectors) {
    const matches = document.querySelectorAll<HTMLElement>(selector);
    for (const el of matches) {
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") {
        continue;
      }
      return el;
    }
  }
  return null;
}

function toTourRect(rect: DOMRect): TourRect {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
    right: rect.right,
    bottom: rect.bottom,
  };
}

export interface OnboardingWalkthroughProps {
  readonly initialOnboardingStatus: OnboardingStatus;
  readonly initialSeenPages: readonly OnboardingPageKey[];
}

export function OnboardingWalkthrough({
  initialOnboardingStatus,
  initialSeenPages,
}: OnboardingWalkthroughProps) {
  const pathname = usePathname();
  const router = useRouter();
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const lastScrolledKeyRef = useRef<string | null>(null);

  const [status, setStatus] = useState<OnboardingStatus>(initialOnboardingStatus);
  const [seenPages, setSeenPages] = useState<readonly OnboardingPageKey[]>(initialSeenPages);
  const [activePageKey, setActivePageKey] = useState<OnboardingPageKey | null>(null);
  const [pageSteps, setPageSteps] = useState<readonly OnboardingStep[]>([]);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TourRect | null>(null);
  const [popoverLayout, setPopoverLayout] = useState<TourPopoverLayout>({
    left: 16,
    top: 84,
    width: 224,
    placement: "center",
    arrowOffset: 112,
  });

  // Sync with any newer localStorage cache on first client mount.
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const local = readLocalUiPreferences();
      if (!local) return;
      if (local.onboardingStatus !== initialOnboardingStatus) {
        setStatus(local.onboardingStatus);
      }
      if (local.seenOnboardingPages.length > 0) {
        setSeenPages((prev) => [...new Set([...prev, ...local.seenOnboardingPages])]);
      }
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [initialOnboardingStatus]);

  const currentStep = pageSteps[stepIndex] ?? null;
  const isActive = Boolean(status === "pending" && activePageKey && currentStep);
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex >= pageSteps.length - 1;

  const markPageSeen = useCallback((pageKey: OnboardingPageKey) => {
    setSeenPages((prev) => (prev.includes(pageKey) ? prev : [...prev, pageKey]));
    setActivePageKey(null);
    setPageSteps([]);
    setStepIndex(0);
    setTargetRect(null);

    const local = readLocalUiPreferences() ?? DEFAULT_UI_PREFERENCES;
    const nextSeen = local.seenOnboardingPages.includes(pageKey)
      ? local.seenOnboardingPages
      : [...local.seenOnboardingPages, pageKey];
    writeLocalUiPreferences({ ...local, seenOnboardingPages: nextSeen });
    void updateUiPreferencesAction({ markOnboardingPageSeen: pageKey }).catch(() => {});
  }, []);

  const skipAllTips = useCallback(() => {
    setStatus("skipped");
    setActivePageKey(null);
    setPageSteps([]);
    setStepIndex(0);
    setTargetRect(null);

    const local = readLocalUiPreferences() ?? DEFAULT_UI_PREFERENCES;
    writeLocalUiPreferences({ ...local, onboardingStatus: "skipped" });
    void updateUiPreferencesAction({ onboardingStatus: "skipped" }).catch(() => {});
  }, []);

  // Trigger per-page tips the first time a user visits each page while onboarding is pending.
  useEffect(() => {
    const checkPageTips = () => {
      const local = readLocalUiPreferences();
      const effectiveStatus = local ? local.onboardingStatus : status;
      if (effectiveStatus !== "pending") {
        setActivePageKey(null);
        setPageSteps([]);
        return;
      }

      const effectiveSeen = local
        ? [...new Set([...seenPages, ...local.seenOnboardingPages])]
        : seenPages;

      const search = typeof window !== "undefined" ? window.location.search : "";
      const pageKey = resolveOnboardingPageKey(pathname, search);
      if (!pageKey || effectiveSeen.includes(pageKey)) {
        setActivePageKey(null);
        setPageSteps([]);
        return;
      }

      const candidates = ONBOARDING_PAGE_STEPS[pageKey] ?? [];
      const available = candidates.filter((step) => findVisibleTarget(step.targetSelectors) !== null);
      if (available.length === 0) {
        setActivePageKey(null);
        setPageSteps([]);
        return;
      }

      setActivePageKey(pageKey);
      setPageSteps(available);
      setStepIndex(0);
      lastScrolledKeyRef.current = null;
    };

    const rafId = window.requestAnimationFrame(checkPageTips);
    const timer = window.setTimeout(checkPageTips, 220);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(timer);
    };
  }, [pathname, seenPages, status]);

  // Replay Tutorial: reset seen pages & status to pending and navigate to /players/groups.
  useEffect(() => {
    const handleReplay = () => {
      lastScrolledKeyRef.current = null;
      setStatus("pending");
      setSeenPages([]);
      setActivePageKey(null);
      setPageSteps([]);
      setStepIndex(0);

      const local = readLocalUiPreferences() ?? DEFAULT_UI_PREFERENCES;
      writeLocalUiPreferences({
        ...local,
        onboardingStatus: "pending",
        seenOnboardingPages: [],
      });
      void updateUiPreferencesAction({
        onboardingStatus: "pending",
        resetOnboardingPages: true,
      }).catch(() => {});

      if (pathname !== "/players/groups") {
        router.push("/players/groups");
      }
    };

    window.addEventListener(START_ONBOARDING_TOUR_EVENT, handleReplay);
    return () => {
      window.removeEventListener(START_ONBOARDING_TOUR_EVENT, handleReplay);
    };
  }, [pathname, router]);

  // Escape key skips the tutorial cleanly.
  useEffect(() => {
    if (!isActive) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        skipAllTips();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isActive, skipAllTips]);

  // Measure target element, scroll into view if needed, and position the anchored tooltip.
  const measureAndPosition = useCallback(() => {
    if (!isActive || !currentStep || typeof window === "undefined") return;

    const targetEl = findVisibleTarget(currentStep.targetSelectors);
    const nextRect = targetEl ? toTourRect(targetEl.getBoundingClientRect()) : null;

    if (targetEl) {
      const scrollKey = `${currentStep.id}:${pathname}`;
      if (lastScrolledKeyRef.current !== scrollKey) {
        lastScrolledKeyRef.current = scrollKey;
        const rect = targetEl.getBoundingClientRect();
        const topSafe = window.innerWidth >= 768 ? 84 : 68;
        const bottomSafe = window.innerWidth >= 768 ? 24 : 96;
        const outOfView = rect.top < topSafe || rect.bottom > window.innerHeight - bottomSafe;
        if (outOfView) {
          const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
          targetEl.scrollIntoView({
            behavior: reducedMotion ? "auto" : "smooth",
            block: "center",
          });
        }
      }
    }

    setTargetRect((prev) => {
      if (!prev && !nextRect) return prev;
      if (
        prev &&
        nextRect &&
        Math.abs(prev.left - nextRect.left) < 1 &&
        Math.abs(prev.top - nextRect.top) < 1 &&
        Math.abs(prev.width - nextRect.width) < 1 &&
        Math.abs(prev.height - nextRect.height) < 1
      ) {
        return prev;
      }
      return nextRect;
    });

    const popoverEl = popoverRef.current;
    const popoverSize = popoverEl
      ? { width: popoverEl.offsetWidth, height: popoverEl.offsetHeight }
      : { width: 224, height: 112 };

    const layout = computeTourPopoverLayout(
      nextRect,
      popoverSize,
      {
        width: window.innerWidth,
        height: window.innerHeight,
      },
      currentStep.preferredPlacement,
    );

    setPopoverLayout((prev) => {
      if (
        prev.left === layout.left &&
        prev.top === layout.top &&
        prev.width === layout.width &&
        prev.placement === layout.placement &&
        prev.arrowOffset === layout.arrowOffset
      ) {
        return prev;
      }
      return layout;
    });
  }, [currentStep, isActive, pathname]);

  useIsomorphicLayoutEffect(() => {
    if (!isActive) return;

    measureAndPosition();
    let scheduledRaf: number | null = requestAnimationFrame(measureAndPosition);
    const t1 = window.setTimeout(measureAndPosition, 120);

    const handleUpdate = () => {
      if (scheduledRaf !== null) return;
      scheduledRaf = requestAnimationFrame(() => {
        scheduledRaf = null;
        measureAndPosition();
      });
    };
    window.addEventListener("resize", handleUpdate);
    window.addEventListener("scroll", handleUpdate, { passive: true, capture: true });

    const observer = new MutationObserver(handleUpdate);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      if (scheduledRaf !== null) cancelAnimationFrame(scheduledRaf);
      window.clearTimeout(t1);
      window.removeEventListener("resize", handleUpdate);
      window.removeEventListener("scroll", handleUpdate, true);
      observer.disconnect();
    };
  }, [isActive, measureAndPosition, stepIndex, pathname]);

  if (!isActive || !currentStep || !activePageKey) return null;

  const pad = 6;

  const handleNext = () => {
    if (isLastStep) {
      markPageSeen(activePageKey);
    } else {
      setStepIndex((prev) => prev + 1);
    }
  };

  return (
    <>
      {/* Non-blocking spotlight ring around the active button/control */}
      {targetRect && (
        <div
          aria-hidden="true"
          data-testid="onboarding-spotlight"
          className="fixed z-[25] pointer-events-none rounded-2xl border-[3px] border-black transition-[left,top,width,height] duration-200 ease-out"
          style={{
            left: `${Math.round(targetRect.left - pad)}px`,
            top: `${Math.round(targetRect.top - pad)}px`,
            width: `${Math.round(targetRect.width + pad * 2)}px`,
            height: `${Math.round(targetRect.height + pad * 2)}px`,
            boxShadow: "0 0 0 4px #ccff00, 0 0 0 6px #000000",
          }}
        />
      )}

      {/* Compact lime green, black, and cream accented contextual tooltip (unnumbered) */}
      <div
        ref={popoverRef}
        role="region"
        aria-labelledby="onboarding-tour-title"
        data-testid="onboarding-tooltip"
        data-step-id={currentStep.id}
        className="fixed z-30 rounded-xl border-2 border-black bg-[#FFFDF7] text-black overflow-visible transition-[left,top] duration-200 ease-out"
        style={{
          left: `${popoverLayout.left}px`,
          top: `${popoverLayout.top}px`,
          width: `${popoverLayout.width}px`,
          maxWidth: "calc(100vw - 24px)",
        }}
      >
        {/* Directional pointer arrow */}
        {popoverLayout.placement === "bottom" && (
          <div
            aria-hidden="true"
            className="absolute -top-[7px] h-3 w-3 rotate-45 border-l-2 border-t-2 border-black bg-[#ccff00]"
            style={{ left: `${popoverLayout.arrowOffset - 6}px` }}
          />
        )}
        {popoverLayout.placement === "top" && (
          <div
            aria-hidden="true"
            className="absolute -bottom-[7px] h-3 w-3 rotate-45 border-r-2 border-b-2 border-black bg-[#f7f4ee]"
            style={{ left: `${popoverLayout.arrowOffset - 6}px` }}
          />
        )}
        {popoverLayout.placement === "right" && (
          <div
            aria-hidden="true"
            className="absolute -left-[7px] h-3 w-3 rotate-45 border-l-2 border-b-2 border-black bg-[#FFFDF7]"
            style={{ top: `${popoverLayout.arrowOffset - 6}px` }}
          />
        )}
        {popoverLayout.placement === "left" && (
          <div
            aria-hidden="true"
            className="absolute -right-[7px] h-3 w-3 rotate-45 border-r-2 border-t-2 border-black bg-[#FFFDF7]"
            style={{ top: `${popoverLayout.arrowOffset - 6}px` }}
          />
        )}

        {/* Inner wrapper keeps rounded clipping clean while arrow stays visible */}
        <div className="rounded-[10px] overflow-hidden">
          {/* Compact lime green + black header bar (unnumbered) */}
          <div className="bg-[#ccff00] border-b-2 border-black px-2.5 py-1.5 flex items-center justify-between gap-1.5">
            <h2
              id="onboarding-tour-title"
              className="font-display text-sm font-black uppercase tracking-tight leading-none text-black truncate"
            >
              {currentStep.title}
            </h2>
            <button
              type="button"
              onClick={skipAllTips}
              aria-label="Skip tutorial"
              data-testid="onboarding-close-button"
              className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-[1.5px] border-black bg-[#FFFDF7] text-black hover:bg-black hover:text-[#ccff00] transition-colors cursor-pointer touch-manipulation before:absolute before:-inset-2 before:content-['']"
            >
              <XIcon className="h-3.5 w-3.5 stroke-[2.5]" />
            </button>
          </div>

          {/* Compact cream body */}
          <div className="bg-[#FFFDF7] px-3 py-2.5">
            <p className="text-xs font-semibold text-neutral-900 leading-snug">
              {currentStep.description}
            </p>
          </div>

          {/* Compact cream footer with Skip, Back, and Next / Got it */}
          <div className="bg-[#f7f4ee] border-t border-black/15 px-3 py-2 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={skipAllTips}
              data-testid="onboarding-skip-button"
              className="min-h-8 px-1 text-xs font-bold text-neutral-700 hover:text-black underline-offset-2 hover:underline cursor-pointer touch-manipulation"
            >
              Skip
            </button>

            <div className="flex items-center gap-1.5">
              {!isFirstStep && (
                <button
                  type="button"
                  onClick={() => setStepIndex((prev) => Math.max(0, prev - 1))}
                  aria-label="Previous tip"
                  data-testid="onboarding-back-button"
                  className="min-h-8 min-w-8 rounded-lg border-[1.5px] border-black bg-[#FFFDF7] hover:bg-white px-2.5 py-1 text-xs font-bold text-black shadow-[1px_1px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer touch-manipulation"
                >
                  ←
                </button>
              )}
              <button
                type="button"
                onClick={handleNext}
                data-testid="onboarding-next-button"
                className="min-h-8 rounded-lg border-[1.5px] border-black bg-black hover:bg-neutral-900 px-3 py-1 text-xs font-bold text-[#ccff00] shadow-[1px_1px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer touch-manipulation"
              >
                {isLastStep ? "Got it" : "Next →"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
