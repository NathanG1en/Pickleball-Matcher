import { useEffect, useState } from "react";
import { AppState, type AppStateStatus } from "react-native";

/**
 * Returns `intervalMs` while the app is active in the foreground and `false`
 * when backgrounded so live session polling pauses automatically.
 */
export function useForegroundRefetchInterval(
  enabled: boolean,
  intervalMs = 5_000,
): number | false {
  const [isForeground, setIsForeground] = useState(
    () => AppState.currentState === "active",
  );

  useEffect(() => {
    const sub = AppState.addEventListener("change", (nextState: AppStateStatus) => {
      setIsForeground(nextState === "active");
    });
    return () => sub.remove();
  }, []);

  return enabled && isForeground ? intervalMs : false;
}
