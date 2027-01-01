import AsyncStorage from "@react-native-async-storage/async-storage";

export interface MatchScoreDraft {
  readonly team1: string;
  readonly team2: string;
}

export type SessionScoreDraftMap = Record<string, MatchScoreDraft>;

const keyFor = (sessionId: string) => `relly_score_drafts_${sessionId}`;

export async function loadScoreDrafts(sessionId: string): Promise<SessionScoreDraftMap> {
  try {
    const raw = await AsyncStorage.getItem(keyFor(sessionId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? (parsed as SessionScoreDraftMap) : {};
  } catch {
    return {};
  }
}

export async function saveScoreDrafts(
  sessionId: string,
  drafts: SessionScoreDraftMap,
): Promise<void> {
  try {
    await AsyncStorage.setItem(keyFor(sessionId), JSON.stringify(drafts));
  } catch {
    // Ignore storage errors on constrained devices
  }
}

export async function clearScoreDrafts(sessionId: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(keyFor(sessionId));
  } catch {
    // Ignore
  }
}
