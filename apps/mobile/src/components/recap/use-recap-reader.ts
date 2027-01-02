import { useCallback, useEffect, useRef, useState } from "react";
import { Animated, Easing } from "react-native";

import {
  clampRecapPage,
  createRecapActiveFlip,
  isRecapHoldGesture,
  RECAP_FLIP_DURATION_MS,
  RECAP_PAGE_DURATION_MS,
  type RecapActiveFlip,
} from "@relly/core/recap/book";
import { NATIVE_DRIVER } from "./recap-motion";

/** Which page is open, the turns still playing, and the clock that turns pages by itself. */
export function useRecapReader({ pageCount, reduced }: { readonly pageCount: number; readonly reduced: boolean }) {
  const [current, setCurrent] = useState(0);
  const [activeFlips, setActiveFlips] = useState<readonly RecapActiveFlip[]>([]);
  const [pausedByButton, setPausedByButton] = useState(false);
  const [holding, setHolding] = useState(false);
  const [progress] = useState(() => new Animated.Value(0));
  const elapsed = useRef(0);
  const heldSince = useRef<number | null>(null);
  const flipTimers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const paused = pausedByButton || holding;
  const lastIndex = pageCount - 1;

  useEffect(() => {
    const timers = flipTimers.current;
    return () => timers.forEach(clearTimeout);
  }, []);

  const turnTo = useCallback(
    (index: number) => {
      const next = clampRecapPage(index, pageCount);
      if (next === current) return;
      elapsed.current = 0;
      progress.setValue(0);
      setCurrent(next);
      if (reduced) {
        setActiveFlips([]);
        return;
      }
      const flip = createRecapActiveFlip(current, next);
      setActiveFlips((flips) => [...flips.filter((entry) => entry.keepIndex !== flip.keepIndex), flip]);
      const timer = setTimeout(() => {
        flipTimers.current.delete(timer);
        setActiveFlips((flips) => flips.filter((entry) => entry !== flip));
      }, RECAP_FLIP_DURATION_MS + 100);
      flipTimers.current.add(timer);
    },
    [current, pageCount, progress, reduced],
  );

  useEffect(() => {
    if (paused || elapsed.current >= 1) return;
    progress.setValue(elapsed.current);
    const clock = Animated.timing(progress, {
      toValue: 1,
      duration: (1 - elapsed.current) * RECAP_PAGE_DURATION_MS,
      easing: Easing.linear,
      useNativeDriver: NATIVE_DRIVER,
      isInteraction: false,
    });
    clock.start(({ finished }) => {
      if (!finished) return;
      elapsed.current = 1;
      if (current < lastIndex) turnTo(current + 1);
    });
    return () => progress.stopAnimation((value) => { elapsed.current = value; });
  }, [current, lastIndex, paused, progress, turnTo]);

  return {
    current,
    lastIndex,
    activeFlips,
    progress,
    paused,
    pausedByButton,
    turnTo,
    togglePause: () => setPausedByButton((value) => !value),
    /** Holding pauses only while held. */
    hold: () => {
      heldSince.current = Date.now();
      setHolding(true);
    },
    release: () => setHolding(false),
    /** False when the press was long enough to be a hold, which shouldn't turn the page. */
    wasTap: () => !isRecapHoldGesture(heldSince.current === null ? null : Date.now() - heldSince.current),
  };
}
