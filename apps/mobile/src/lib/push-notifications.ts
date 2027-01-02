import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";

import { createPushDevice, PushNotSetUpError, type PushPermission } from "@/lib/push-device";

const STORAGE_KEY = "relly_push_device_v1";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

function toPermission(status: Notifications.NotificationPermissionsStatus): PushPermission {
  if (status.granted) return "granted";
  return status.canAskAgain ? "askable" : "blocked";
}

/** Set by `EXPO_PUBLIC_EAS_PROJECT_ID` (see `docs/mobile-push-alerts.md`). */
function requireProjectId(): string {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (typeof projectId === "string" && projectId) return projectId;
  console.warn("Push alerts need an Expo project. Set EXPO_PUBLIC_EAS_PROJECT_ID: docs/mobile-push-alerts.md");
  throw new PushNotSetUpError();
}

/** Android shows nothing without a channel, and asks for permission only once one exists. */
async function ensureChannel(): Promise<void> {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync("default", {
    name: "Court alerts",
    importance: Notifications.AndroidImportance.HIGH,
  });
}

export const pushDevice = createPushDevice({
  getPermission: async () => toPermission(await Notifications.getPermissionsAsync()),
  requestPermission: async () => {
    await ensureChannel();
    return toPermission(await Notifications.requestPermissionsAsync());
  },
  getToken: async () => {
    const projectId = requireProjectId();
    await ensureChannel();
    return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  },
  stopAlerts: () => Notifications.unregisterForNotificationsAsync(),
  readStored: () => SecureStore.getItemAsync(STORAGE_KEY),
  writeStored: (value) => SecureStore.setItemAsync(STORAGE_KEY, value),
  // Names one install in the database. It grants nothing, so Math.random is enough.
  newDeviceId: () =>
    Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join(""),
  deviceLabel: Platform.OS === "ios" ? "iPhone app" : "Android app",
  checkSetUp: () => void requireProjectId(),
});
