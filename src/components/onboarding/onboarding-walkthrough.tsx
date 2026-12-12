"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { updateUiPreferencesAction } from "@/app/actions/player-account";
import {
  DEFAULT_UI_PREFERENCES,
  readLocalUiPreferences,
  writeLocalUiPreferences,
  type OnboardingStatus,
} from "@/lib/preferences/ui-preferences";
import {
  clearActiveTourState,
  computeTourPopoverLayout,
  dispatchOnboardingStepChange,
  loadActiveTourState,
  ONBOARDING_STEP_CHANGE_EVENT,
  ONBOARDING_STEPS,
  saveActiveTourState,
  shouldAutoStartOnboarding,
  START_ONBOARDING_TOUR_EVENT,
  STOP_ONBOARDING_TOUR_EVENT,
  type TourPopoverLayout,
  type TourRect,
} from "@/lib/onboarding/tutorial-steps";
import { XIcon } from "@/components/ui/icons";

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

function findVisibleTarget(selectors?: readonly string[]): HTMLElement | null {
  if (typeof document === "undefined" || !selectors?.length) return null;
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
}

export function OnboardingWalkthrough({ initialOnboardingStatus }: OnboardingWalkthroughProps) {
  const pathname = usePathname();
  const router = useRouter();
  const popoverRef = useRef<HTMLDivElement | null>(null);
  const autoStartCheckedRef = useRef(false);
  const lastScrolledKeyRef = useRef<string | null>(null);

  const [isActive, setIsActive] = useState(false);
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<TourRect | null>(null);
  const [popoverLayout, setPopoverLayout] = useState<TourPopoverLayout>({
    left: 16,
    top: 84,
    width: 224,
    placement: "center",
    arrowOffset: 112,
  });

  const currentStep = ONBOARDING_STEPS[stepIndex] ?? ONBOARDING_STEPS[0];
  const totalSteps = ONBOARDING_STEPS.length;
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === totalSteps - 1;

  const persistStatus = useCallback((status: OnboardingStatus) => {
    const local = readLocalUiPreferences() ?? DEFAULT_UI_PREFERENCES;
    writeLocalUiPreferences({ ...local, onboardingStatus: status });
    void updateUiPreferencesAction({ onboardingStatus: status }).catch(() => {});
  }, []);

  const finishTour = useCallback(
    (status: "completed" | "skipped", navigateToGroups = false) => {
      setIsActive(false);
      setTargetRect(null);
      clearActiveTourState();
      persistStatus(status);
      if ((navigateToGroups || pathname === "/tutorial") && pathname !== "/players/groups") {
        router.push("/players/groups");
      }
    },
    [pathname, persistStatus, router],
  );

  const goToStep = useCallback(
    (nextIndex: number) => {
      if (nextIndex < 0) return;
      if (nextIndex >= ONBOARDING_STEPS.length) {
        finishTour("completed", true);
        return;
      }
      const nextStep = ONBOARDING_STEPS[nextIndex];
      setStepIndex(nextIndex);
      saveActiveTourState({ active: true, stepIndex: nextIndex });
      dispatchOnboardingStepChange(nextIndex);
      if (nextStep.route && pathname !== nextStep.route) {
        router.push(nextStep.route);
      }
    },
    [finishTour, pathname, router],
  );

  // Resume an in-progress tour across route navigations, or auto-start for brand-new users.
  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      const saved = loadActiveTourState();
      if (saved?.active) {
        setStepIndex(saved.stepIndex);
        setIsActive(true);
        dispatchOnboardingStepChange(saved.stepIndex);
        autoStartCheckedRef.current = true;
        return;
      }

      if (autoStartCheckedRef.current) return;

      const onTutorialRoute = shouldAutoStartOnboarding(pathname);
      if (!onTutorialRoute) return;

      // Auto-start immediately when visiting /tutorial (either from fresh signup or direct link)
      const local = readLocalUiPreferences();
      const alreadyDone =
        initialOnboardingStatus !== "pending" &&
        (!local || local.onboardingStatus !== "pending");
      if (alreadyDone && pathname !== "/tutorial") {
        autoStartCheckedRef.current = true;
        return;
      }

      autoStartCheckedRef.current = true;
      setStepIndex(0);
      setIsActive(true);
      saveActiveTourState({ active: true, stepIndex: 0 });
      dispatchOnboardingStepChange(0);
    });

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [initialOnboardingStatus, pathname, router]);

  // Allow replaying the tour from anywhere via the custom event.
  useEffect(() => {
    const handleStart = () => {
      lastScrolledKeyRef.current = null;
      setStepIndex(0);
      setIsActive(true);
      saveActiveTourState({ active: true, stepIndex: 0 });
      dispatchOnboardingStepChange(0);
      const firstRoute = ONBOARDING_STEPS[0]?.route ?? "/tutorial";
      if (pathname !== firstRoute) {
        router.push(firstRoute);
      }
    };
    const handleStepSync = (event: Event) => {
      const detail = (event as CustomEvent<{ stepIndex?: number }>).detail;
      if (
        typeof detail?.stepIndex === "number" &&
        detail.stepIndex >= 0 &&
        detail.stepIndex < ONBOARDING_STEPS.length
      ) {
        setStepIndex(detail.stepIndex);
      }
    };
    const handleStop = () => {
      finishTour("skipped", false);
    };
    window.addEventListener(START_ONBOARDING_TOUR_EVENT, handleStart);
    window.addEventListener(ONBOARDING_STEP_CHANGE_EVENT, handleStepSync);
    window.addEventListener(STOP_ONBOARDING_TOUR_EVENT, handleStop);
    return () => {
      window.removeEventListener(START_ONBOARDING_TOUR_EVENT, handleStart);
      window.removeEventListener(ONBOARDING_STEP_CHANGE_EVENT, handleStepSync);
      window.removeEventListener(STOP_ONBOARDING_TOUR_EVENT, handleStop);
    };
  }, [finishTour, pathname, router]);

  // Escape key skips the tour cleanly.
  useEffect(() => {
    if (!isActive) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        finishTour("skipped");
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [finishTour, isActive]);

  // Measure target element, scroll it into view, and position the anchored tooltip.
  const measureAndPosition = useCallback(() => {
    if (!isActive || typeof window === "undefined") return;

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
  }, [
    currentStep.id,
    currentStep.preferredPlacement,
    currentStep.targetSelectors,
    isActive,
    pathname,
  ]);

  useIsomorphicLayoutEffect(() => {
    if (!isActive) return;

    measureAndPosition();
    const rafId = requestAnimationFrame(measureAndPosition);
    // Re-measure briefly after route transitions so lazily mounted targets lock in.
    const t1 = window.setTimeout(measureAndPosition, 120);
    const t2 = window.setTimeout(measureAndPosition, 350);

    const handleUpdate = () => measureAndPosition();
    window.addEventListener("resize", handleUpdate);
    window.addEventListener("scroll", handleUpdate, { passive: true, capture: true });

    const observer = new MutationObserver(handleUpdate);
    observer.observe(document.body, { childList: true, subtree: true });

    return () => {
      cancelAnimationFrame(rafId);
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", handleUpdate);
      window.removeEventListener("scroll", handleUpdate, true);
      observer.disconnect();
    };
  }, [isActive, measureAndPosition, stepIndex, pathname]);

  // Advance automatically when the user clicks an interactive target button.
  useEffect(() => {
    if (!isActive || !currentStep.advanceOnTargetClick) return;
    const targetEl = findVisibleTarget(currentStep.targetSelectors);
    if (!targetEl) return;

    const handleTargetClick = () => {
      const nextIndex = stepIndex + 1;
      if (nextIndex < ONBOARDING_STEPS.length) {
        setStepIndex(nextIndex);
        saveActiveTourState({ active: true, stepIndex: nextIndex });
        dispatchOnboardingStepChange(nextIndex);
      }
    };

    targetEl.addEventListener("click", handleTargetClick, { passive: true });
    return () => {
      targetEl.removeEventListener("click", handleTargetClick);
    };
  }, [currentStep.advanceOnTargetClick, currentStep.targetSelectors, isActive, pathname, stepIndex]);

  if (!isActive) return null;

  const progressPercent = Math.round(((stepIndex + 1) / totalSteps) * 100);
  const pad = 6;

  return (
    <>
      {/* Non-blocking spotlight ring around the active button/control */}
      {targetRect && (
        <div
          aria-hidden="true"
          data-testid="onboarding-spotlight"
          className="fixed z-[60] pointer-events-none rounded-2xl border-[3px] border-black transition-[left,top,width,height] duration-200 ease-out"
          style={{
            left: `${Math.round(targetRect.left - pad)}px`,
            top: `${Math.round(targetRect.top - pad)}px`,
            width: `${Math.round(targetRect.width + pad * 2)}px`,
            height: `${Math.round(targetRect.height + pad * 2)}px`,
            boxShadow: "0 0 0 4px #ccff00, 0 0 0 6px #000000",
          }}
        />
      )}

      {/* Compact lime green, black, and cream accented walkthrough tooltip */}
      <div
        ref={popoverRef}
        role="dialog"
        aria-modal="false"
        aria-labelledby="onboarding-tour-title"
        data-testid="onboarding-tooltip"
        data-step-id={currentStep.id}
        className="fixed z-[70] rounded-xl border-2 border-black bg-[#FFFDF7] text-black overflow-visible transition-[left,top] duration-200 ease-out"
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
          {/* Compact lime green + black header bar */}
          <div className="bg-[#ccff00] border-b-2 border-black px-2.5 py-1.5 flex items-center justify-between gap-1.5">
            <h2
              id="onboarding-tour-title"
              className="font-display text-sm font-black uppercase tracking-tight leading-none text-black truncate"
            >
              {currentStep.title}
            </h2>
            <div className="flex items-center gap-1 shrink-0">
              <span
                data-testid="onboarding-step-counter"
                className="rounded bg-black px-1.5 py-0.5 font-mono text-[10px] font-bold leading-none text-[#ccff00]"
              >
                {stepIndex + 1}/{totalSteps}
              </span>
              <button
                type="button"
                onClick={() => finishTour("skipped")}
                aria-label="Skip tutorial"
                data-testid="onboarding-close-button"
                className="flex h-5 w-5 items-center justify-center rounded border-[1.5px] border-black bg-[#FFFDF7] text-black hover:bg-black hover:text-[#ccff00] transition-colors cursor-pointer"
              >
                <XIcon className="h-2.5 w-2.5 stroke-[2.5]" />
              </button>
            </div>
          </div>

          {/* Slim progress strip */}
          <div className="h-1 w-full bg-black/15" aria-hidden="true">
            <div
              className="h-full bg-black transition-[width] duration-200 ease-out"
              style={{ width: `${progressPercent}%` }}
            />
          </div>

          {/* Compact cream body */}
          <div className="bg-[#FFFDF7] px-2.5 py-2">
            <p className="text-[11px] font-semibold text-neutral-900 leading-snug">
              {currentStep.description}
            </p>
          </div>

          {/* Compact cream footer with Skip, Back, and Next / Finish */}
          <div className="bg-[#f7f4ee] border-t border-black/15 px-2.5 py-1.5 flex items-center justify-between gap-1.5">
            <button
              type="button"
              onClick={() => finishTour("skipped")}
              data-testid="onboarding-skip-button"
              className="text-[11px] font-bold text-neutral-700 hover:text-black underline-offset-2 hover:underline cursor-pointer"
            >
              Skip
            </button>

            <div className="flex items-center gap-1">
              {!isFirstStep && (
                <button
                  type="button"
                  onClick={() => goToStep(stepIndex - 1)}
                  aria-label="Previous step"
                  data-testid="onboarding-back-button"
                  className="rounded-md border-[1.5px] border-black bg-[#FFFDF7] hover:bg-white px-2 py-0.5 text-[11px] font-bold text-black shadow-[1px_1px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all cursor-pointer"
                >
                  ←
                </button>
              )}
              <button
                type="button"
                onClick={() => (isLastStep ? finishTour("completed", true) : goToStep(stepIndex + 1))}
                data-testid="onboarding-next-button"
                className="rounded-md border-[1.5px] border-black bg-black hover:bg-neutral-900 px-2.5 py-0.5 text-[11px] font-bold text-[#ccff00] shadow-[1px_1px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all cursor-pointer"
              >
                {currentStep.primaryLabel ?? "Next →"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
