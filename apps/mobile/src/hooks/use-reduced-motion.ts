import { useEffect, useState } from "react";
import { AccessibilityInfo } from "react-native";

/** The phone's Reduce Motion setting, or null until it has been read. */
export function useReducedMotion(): boolean | null {
  const [reduced, setReduced] = useState<boolean | null>(null);

  useEffect(() => {
    let active = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => active && setReduced(enabled))
      .catch(() => active && setReduced(false));
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);
    return () => {
      active = false;
      subscription?.remove();
    };
  }, []);

  return reduced;
}
