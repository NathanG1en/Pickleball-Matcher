import AsyncStorage from "@react-native-async-storage/async-storage";

export { shouldShowRecapInvitation } from "./invitation-rule";

const seenKey = (accountId: string, year: number) => `relly_recap_seen_v1:${accountId}:${year}`;

/**
 * The account remembers a closed invitation on every device, as on the PWA. This phone also keeps
 * a copy, so a failed request can't bring the invitation back.
 */
export async function wasRecapSeenOnDevice(accountId: string, year: number): Promise<boolean> {
  return (await AsyncStorage.getItem(seenKey(accountId, year)).catch(() => null)) === "true";
}

export async function rememberRecapSeen(accountId: string, year: number): Promise<void> {
  await AsyncStorage.setItem(seenKey(accountId, year), "true").catch(() => {});
}
