import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Linking, Platform } from "react-native";

import { useAuth } from "@/lib/auth-context";
import type { PushDeviceState } from "@/lib/push-device";
import { pushDevice } from "@/lib/push-notifications";

export const DEVICE_ALERTS_KEY = "device-alerts";

const BLOCKED_MESSAGE =
  Platform.OS === "android"
    ? "Blocked: turn on in Android Settings → Notifications."
    : "Blocked: turn on in iPhone Settings → Notifications.";

/**
 * Whether alerts are on for this phone, and turning them on or off: the app's version of the PWA's
 * `useDevicePush`. Every screen shares one answer. Reading it also registers the phone again, which
 * is how `useAlertRegistration` keeps the saved token current.
 */
export function useDeviceAlerts() {
  const { api, account } = useAuth();
  const queryClient = useQueryClient();
  const accountId = account?.id ?? null;
  const queryKey = [DEVICE_ALERTS_KEY, accountId];

  const { data, isPending } = useQuery({
    queryKey,
    queryFn: () => pushDevice.sync(api, accountId!),
    enabled: accountId !== null,
    staleTime: Infinity,
  });
  const change = useMutation({
    mutationFn: (on: boolean) =>
      on ? pushDevice.enable(api, accountId!) : pushDevice.disable(api, accountId!),
    onSuccess: (state: PushDeviceState) => queryClient.setQueryData(queryKey, state),
  });

  const enabled = data?.enabled ?? false;
  const blocked = data?.permission === "blocked";
  const error = change.error
    ? change.error.name === "PushNotSetUpError"
      ? change.error.message
      : change.variables
        ? "Could not turn on alerts. Try again."
        : "Could not turn off alerts. Try again."
    : null;

  function enable() {
    if (!accountId || change.isPending) return;
    // The phone won't show its question again, so go where the player can change the answer.
    if (blocked) void Linking.openSettings();
    else change.mutate(true);
  }

  return {
    enabled,
    synced: !isPending,
    busy: change.isPending,
    blocked,
    /** Why alerts can't be on, or what went wrong. */
    message: error ?? (blocked ? BLOCKED_MESSAGE : null),
    enableLabel: blocked ? "Open Settings" : "Enable notifications",
    enable,
    disable: () => {
      if (accountId && !change.isPending) change.mutate(false);
    },
  };
}

export type DeviceAlerts = ReturnType<typeof useDeviceAlerts>;
