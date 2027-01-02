import { useQueryClient } from "@tanstack/react-query";
import { useIsFocused } from "expo-router";
import { useEffect, useState } from "react";

import type { HomeResponse } from "@relly/api-client";
import { PORTAL_SLAM_DELAY_MS } from "@relly/core/recap/portal-slam-animation";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useAuth } from "@/lib/auth-context";
import { rememberRecapSeen, shouldShowRecapInvitation, wasRecapSeenOnDevice } from "@/lib/recap/invitation";

/** Decides when the recap invitation covers Home, and remembers that it was answered. */
export function useRecapInvitation(recap: HomeResponse["recap"] | undefined) {
  const { api, account } = useAuth();
  const queryClient = useQueryClient();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const [seenOnDevice, setSeenOnDevice] = useState<boolean | null>(null);
  const [showing, setShowing] = useState(false);
  const accountId = account?.id;
  const year = recap?.year;

  useEffect(() => {
    if (!accountId || !year) return;
    let active = true;
    void wasRecapSeenOnDevice(accountId, year).then((seen) => active && setSeenOnDevice(seen));
    return () => {
      active = false;
    };
  }, [accountId, year, focused]);

  const due = focused && reduced !== null && shouldShowRecapInvitation(recap, seenOnDevice);
  useEffect(() => {
    if (!due) return;
    const timer = setTimeout(() => setShowing(true), reduced ? 0 : PORTAL_SLAM_DELAY_MS);
    return () => clearTimeout(timer);
  }, [due, reduced]);

  return {
    visible: due && showing,
    reduced: reduced ?? true,
    dismiss: () => {
      setShowing(false);
      setSeenOnDevice(true);
      if (!accountId || !year) return;
      void rememberRecapSeen(accountId, year);
      api.recap
        .markStatus("seen")
        .then(() => queryClient.invalidateQueries({ queryKey: ["groups", "home"] }))
        .catch(() => {});
    },
  };
}
