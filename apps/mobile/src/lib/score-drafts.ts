import AsyncStorage from "@react-native-async-storage/async-storage";

export interface MatchScoreDraft {
  readonly team1: string;
  readonly team2: string;
}

export type SessionScoreDraftMap = Record<string, MatchScoreDraft>;

/** Typed scores belong to the account that typed them, like the offline queue. */
const keyFor = (accountId: string, sessionId: string) => `relly_score_drafts_${accountId}_${sessionId}`;

export async function loadScoreDrafts(accountId: string, sessionId: string): Promise<SessionScoreDraftMap> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(accountId, sessionId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as SessionScoreDraftMap) : {};
  } catch {
    return {};
  }
}

export async function saveScoreDrafts(
  accountId: string,
  sessionId: string,
  drafts: SessionScoreDraftMap,
): Promise<void> {
  try {
    if (Object.keys(drafts).length === 0) await AsyncStorage.removeItem(keyFor(accountId, sessionId));
    else await AsyncStorage.setItem(keyFor(accountId, sessionId), JSON.stringify(drafts));
  } catch {
    // Ignore storage errors on constrained devices
  }
}
