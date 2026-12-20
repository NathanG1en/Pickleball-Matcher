"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type TransitionEvent,
} from "react";
import {
  clampRecapPage,
  createRecapActiveFlip,
  getRecapLeafState,
  getRecapSegmentFill,
  getRecapTapDirection,
  isRecapHoldGesture,
  isRecapLeafVisible,
  RECAP_FLIP_DURATION_MS,
  RECAP_PAGE_DURATION_MS,
  type RecapActiveFlip,
} from "@/lib/recap/book";
import type { RecapPageData } from "@/lib/recap/recap-engine";
import { PauseIcon, PlayIcon } from "@/components/ui/icons";
import { useHydrated } from "@/lib/utils/hydration";
import { CoverPage, RecapChapterPage } from "./recap-pages";

export interface RecapBookProps {
  readonly year: number;
  readonly playerName: string;
  readonly recapPages: readonly RecapPageData[];
}

interface RecapLeaf {
  readonly key: string;
  readonly label: string;
  readonly content: ReactNode;
}

interface ActiveFlipEntry extends RecapActiveFlip {
  readonly id: number;
}

const DRAG_THRESHOLD_PX = 12;

export function RecapBook({ year, playerName, recapPages }: RecapBookProps) {
  const hydrated = useHydrated();
  const [current, setCurrent] = useState(0);
  const [progress, setProgress] = useState(0);
  const [activeFlips, setActiveFlips] = useState<readonly ActiveFlipEntry[]>([]);
  // Press-and-hold pauses only while held; the Pause button pauses until pressed again.
  const [isHolding, setIsHolding] = useState(false);
  const [isPausedByUser, setIsPausedByUser] = useState(false);
  const isPaused = isHolding || isPausedByUser;

  const elapsedRef = useRef(0);
  const holdStartedAtRef = useRef<number | null>(null);
  const pointerStartPosRef = useRef<{ x: number; y: number } | null>(null);
  const holdMovedRef = useRef(false);
  const suppressNextClickRef = useRef(false);
  const flipTimersRef = useRef<Map<number, ReturnType<typeof setTimeout>>>(new Map());
  const nextFlipIdRef = useRef(0);

  const pages: readonly RecapLeaf[] = [
    { key: "cover", label: "Cover", content: <CoverPage year={year} playerName={playerName} /> },
    ...recapPages.map((page, index) => ({
      key: page.key,
      label: `Page ${index + 1}`,
      content: <RecapChapterPage page={page} pageNumber={index + 1} />,
    })),
  ];
  const lastIndex = pages.length - 1;

  useEffect(() => {
    const timers = flipTimersRef.current;
    return () => {
      for (const timer of timers.values()) {
        clearTimeout(timer);
      }
      timers.clear();
    };
  }, []);

  const turnToPage = useCallback(
    (nextIndex: number) => {
      const clamped = clampRecapPage(nextIndex, pages.length);
      if (clamped === current) return;
      elapsedRef.current = 0;
      setProgress(0);

      const reduceMotion =
        typeof window !== "undefined" &&
        (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);

      if (reduceMotion) {
        for (const timer of flipTimersRef.current.values()) {
          clearTimeout(timer);
        }
        flipTimersRef.current.clear();
        setActiveFlips([]);
      } else {
        const id = ++nextFlipIdRef.current;
        const flip: ActiveFlipEntry = { id, ...createRecapActiveFlip(current, clamped) };
        setActiveFlips((flips) => {
          const next: ActiveFlipEntry[] = [];
          for (const existing of flips) {
            if (existing.keepIndex === flip.keepIndex) {
              const oldTimer = flipTimersRef.current.get(existing.id);
              if (oldTimer !== undefined) {
                clearTimeout(oldTimer);
                flipTimersRef.current.delete(existing.id);
              }
            } else {
              next.push(existing);
            }
          }
          next.push(flip);
          return next;
        });
        const timer = setTimeout(() => {
          flipTimersRef.current.delete(id);
          setActiveFlips((flips) => flips.filter((entry) => entry.id !== id));
        }, RECAP_FLIP_DURATION_MS + 100);
        flipTimersRef.current.set(id, timer);
      }

      setCurrent(clamped);
    },
    [current, pages.length],
  );

  const handleLeafTransitionEnd = (index: number, event: TransitionEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget || event.propertyName !== "transform") return;
    setActiveFlips((flips) => {
      let changed = false;
      const remaining = flips.filter((flip) => {
        if (flip.watchIndex !== index) return true;
        changed = true;
        const timer = flipTimersRef.current.get(flip.id);
        if (timer !== undefined) {
          clearTimeout(timer);
          flipTimersRef.current.delete(flip.id);
        }
        return false;
      });
      return changed ? remaining : flips;
    });
  };

  const goNext = () => {
    if (current >= lastIndex) return;
    turnToPage(current + 1);
  };

  const goBack = () => {
    if (current <= 0) return;
    turnToPage(current - 1);
  };

  useEffect(() => {
    if (isPaused) return;
    if (current === lastIndex && elapsedRef.current >= RECAP_PAGE_DURATION_MS) return;

    let frameId = 0;
    let lastFrameTime = performance.now();

    const tick = (now: number) => {
      const delta = Math.min(100, Math.max(0, now - lastFrameTime));
      lastFrameTime = now;
      elapsedRef.current = Math.min(RECAP_PAGE_DURATION_MS, elapsedRef.current + delta);
      setProgress(elapsedRef.current / RECAP_PAGE_DURATION_MS);

      if (elapsedRef.current >= RECAP_PAGE_DURATION_MS) {
        if (current < lastIndex) {
          turnToPage(current + 1);
        }
        return;
      }

      frameId = requestAnimationFrame(tick);
    };

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [current, isPaused, lastIndex, turnToPage]);

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    holdStartedAtRef.current = performance.now();
    pointerStartPosRef.current = { x: event.clientX, y: event.clientY };
    holdMovedRef.current = false;
    suppressNextClickRef.current = false;
    setIsHolding(true);
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = pointerStartPosRef.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
      holdMovedRef.current = true;
    }
  };

  const onPointerUp = () => {
    const heldMs = holdStartedAtRef.current !== null ? performance.now() - holdStartedAtRef.current : null;
    suppressNextClickRef.current = holdMovedRef.current || isRecapHoldGesture(heldMs);
    holdStartedAtRef.current = null;
    pointerStartPosRef.current = null;
    holdMovedRef.current = false;
    setIsHolding(false);
  };

  const onPointerCancelOrLeave = () => {
    if (holdStartedAtRef.current !== null) {
      suppressNextClickRef.current = true;
      holdStartedAtRef.current = null;
      pointerStartPosRef.current = null;
      holdMovedRef.current = false;
    }
    setIsHolding(false);
  };

  const onBookClick = (event: MouseEvent<HTMLDivElement>) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    if (getRecapTapDirection(event.clientX, rect.left, rect.width) === "back") {
      goBack();
    } else {
      goNext();
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // Nested scroll regions and controls own their keys (Space scrolls the poster).
    if (event.target !== event.currentTarget) return;
    if (event.key === "ArrowRight") goNext();
    if (event.key === "ArrowLeft") goBack();
    if (event.key === " ") {
      event.preventDefault();
      setIsPausedByUser((paused) => !paused);
    }
  };

  return (
    <div className="recap-reader flex flex-col items-center" data-hydrated={hydrated ? "true" : undefined}>
      <div className="flex recap-reader-width items-center gap-2.5">
        <div aria-hidden="true" data-testid="recap-progress" className="flex flex-1 items-center gap-1.5">
          {pages.map((page, index) => {
            const fill = getRecapSegmentFill(index, current, progress);
            return (
              <div key={page.key} className="h-2.5 flex-1 overflow-hidden rounded-full border-2 border-black bg-white">
                <div className="h-full w-full origin-left bg-black" style={{ transform: `scaleX(${fill})` }} />
              </div>
            );
          })}
        </div>
        <button
          type="button"
          onClick={() => setIsPausedByUser((paused) => !paused)}
          aria-pressed={isPausedByUser}
          aria-label={isPausedByUser ? "Resume auto page turn" : "Pause auto page turn"}
          title={isPausedByUser ? "Resume" : "Pause"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-black bg-white text-black shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity]"
        >
          {isPausedByUser ? <PlayIcon className="h-3.5 w-3.5" /> : <PauseIcon className="h-3.5 w-3.5" />}
        </button>
      </div>

      <div className="recap-stage recap-reader-width">
        <div
          role="region"
          aria-roledescription="book"
          aria-label={`${year} Pickleball Recap`}
          tabIndex={0}
          data-paused={isPaused ? "true" : undefined}
          onKeyDown={onKeyDown}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerCancelOrLeave}
          onLostPointerCapture={onPointerCancelOrLeave}
          onPointerLeave={onPointerCancelOrLeave}
          onClick={onBookClick}
          onContextMenu={(event) => event.preventDefault()}
          className={`recap-book relative aspect-[3/4] w-full select-none touch-pan-y outline-none focus-visible:ring-4 focus-visible:ring-black/30 rounded-r-2xl ${
            pages.length > 1 ? "cursor-pointer" : ""
          }`}
        >
          {pages.map((page, index) => {
            const { flipped, zIndex } = getRecapLeafState(index, current, pages.length);
            const visible = isRecapLeafVisible(index, current, activeFlips);
            return (
              <section
                key={page.key}
                aria-label={page.label}
                aria-hidden={index !== current}
                inert={index !== current}
                data-flipped={flipped ? "true" : undefined}
                data-current={index === current ? "true" : undefined}
                data-leaf-hidden={visible ? undefined : "true"}
                onTransitionEnd={(event) => handleLeafTransitionEnd(index, event)}
                className="recap-leaf absolute inset-0"
                style={{ zIndex }}
              >
                {page.content}
              </section>
            );
          })}
        </div>
      </div>

      <nav aria-label="Recap pages" className="flex recap-reader-width items-center justify-between gap-3">
        <button
          type="button"
          onClick={goBack}
          disabled={current === 0}
          className="rounded-xl border-2 border-black bg-white px-4 py-2 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] disabled:opacity-40 disabled:shadow-none disabled:pointer-events-none"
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
          className="rounded-xl border-2 border-black bg-[#ccff00] px-4 py-2 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] disabled:opacity-40 disabled:shadow-none disabled:pointer-events-none"
        >
          {current === 0 ? "Open" : "Next"}
        </button>
      </nav>
    </div>
  );
}
