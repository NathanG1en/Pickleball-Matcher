import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { usePathname, useRouter, useSegments } from "expo-router";
import { useEffect } from "react";
import { AppState } from "react-native";

import { DEVICE_ALERTS_KEY, useDeviceAlerts } from "@/hooks/use-device-alerts";
import { useAuth } from "@/lib/auth-context";
import { alertPath } from "@/lib/push-device";

/**
 * Runs once, at the root of the app: registers the phone again when a player with alerts on opens
 * the app or signs in, notices a change made in the phone's Settings, and opens the page an alert
 * is about when it is tapped.
 */
export function useAlertRegistration() {
  const { account, isLoading } = useAuth();
  const queryClient = useQueryClient();
  const accountId = account?.id ?? null;
  useDeviceAlerts();

  useEffect(() => {
    if (!accountId) {
      queryClient.removeQueries({ queryKey: [DEVICE_ALERTS_KEY] });
      return;
    }
    let state = AppState.currentState;
    const subscription = AppState.addEventListener("change", (next) => {
      // iOS also reports "inactive" around its own permission question; only a real return counts.
      if (state === "background" && next === "active") {
        void queryClient.invalidateQueries({ queryKey: [DEVICE_ALERTS_KEY] });
      }
      if (next !== "inactive") state = next;
    });
    return () => subscription.remove();
  }, [accountId, queryClient]);

  // Covers a tap while the app is open, in the background, and one that started the app.
  const response = Notifications.useLastNotificationResponse();
  const router = useRouter();
  const pathname = usePathname();
  const signedInScreens = useSegments()[0] !== "(auth)";

  useEffect(() => {
    // A signed-out player signs in first, then lands on the page.
    if (!response || isLoading || !accountId || !signedInScreens) return;
    if (response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const path = alertPath(response.notification.request.content.data);
    Notifications.clearLastNotificationResponse();
    void queryClient.invalidateQueries({ queryKey: ["poll"] });
    void queryClient.invalidateQueries({ queryKey: ["group-polls"] });
    if (path !== pathname) router.push(path as Parameters<typeof router.push>[0]);
  }, [response, isLoading, accountId, signedInScreens, pathname, queryClient, router]);
}
