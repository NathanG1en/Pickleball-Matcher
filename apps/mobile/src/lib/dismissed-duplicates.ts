import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";

const keyFor = (sessionId: string) => `relly_dismissed_duplicates_${sessionId}`;

/** Duplicate-game warnings dismissed on this device, kept per session. */
export function useDismissedDuplicates(sessionId: string) {
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(keyFor(sessionId))
      .then((raw) => {
        const stored: unknown = raw ? JSON.parse(raw) : [];
        if (active && Array.isArray(stored)) setDismissed(new Set(stored.map(String)));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [sessionId]);

  function dismiss(...matchIds: string[]) {
    const next = new Set([...dismissed, ...matchIds]);
    setDismissed(next);
    AsyncStorage.setItem(keyFor(sessionId), JSON.stringify([...next])).catch(() => undefined);
  }

  return { dismissed, dismiss };
}
