/**
 * Cross-platform key-value storage contract shared between web (`localStorage`)
 * and React Native (MMKV / AsyncStorage).
 */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function createMemoryStorage(initial?: Record<string, string>): KeyValueStorage {
  const map = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem(key) {
      return map.get(key) ?? null;
    },
    setItem(key, value) {
      map.set(key, value);
    },
    removeItem(key) {
      map.delete(key);
    },
  };
}

export interface RecentGroup {
  id: string;
  name: string;
  visitedAt: number;
}

const RECENT_GROUPS_KEY = "pickleball_recent_groups";
const MAX_RECENT_GROUPS = 5;

export function createRecentGroupsStore(
  storage: KeyValueStorage,
  onChange?: () => void,
) {
  function getSnapshot(): string {
    try {
      return storage.getItem(RECENT_GROUPS_KEY) || "[]";
    } catch {
      return "[]";
    }
  }

  function list(): RecentGroup[] {
    try {
      return JSON.parse(getSnapshot());
    } catch {
      return [];
    }
  }

  function save(group: { id: string; name: string }, now = Date.now()): void {
    try {
      const existing = list();
      const filtered = existing.filter(
        (g) => g.id !== group.id && g.name.toLowerCase() !== group.name.toLowerCase(),
      );
      filtered.unshift({
        id: group.id,
        name: group.name.trim(),
        visitedAt: now,
      });
      storage.setItem(RECENT_GROUPS_KEY, JSON.stringify(filtered.slice(0, MAX_RECENT_GROUPS)));
      onChange?.();
    } catch {
      // Ignore storage quota or private-browsing errors
    }
  }

  function remove(groupId: string): void {
    try {
      const raw = storage.getItem(RECENT_GROUPS_KEY);
      if (!raw) return;
      const existing: RecentGroup[] = JSON.parse(raw);
      const filtered = existing.filter((g) => g.id !== groupId);
      storage.setItem(RECENT_GROUPS_KEY, JSON.stringify(filtered));
      onChange?.();
    } catch {
      // Ignore storage errors
    }
  }

  function clear(): void {
    try {
      storage.removeItem(RECENT_GROUPS_KEY);
      onChange?.();
    } catch {
      // Ignore storage errors
    }
  }

  return { getSnapshot, list, save, remove, clear };
}
