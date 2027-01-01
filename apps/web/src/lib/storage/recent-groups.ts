import {
  createRecentGroupsStore,
  type KeyValueStorage,
  type RecentGroup,
} from "@relly/core/storage/adapter";

export type { RecentGroup };

const browserStorage: KeyValueStorage = {
  getItem(key) {
    if (typeof window === "undefined") return null;
    return localStorage.getItem(key);
  },
  setItem(key, value) {
    if (typeof window === "undefined") return;
    localStorage.setItem(key, value);
  },
  removeItem(key) {
    if (typeof window === "undefined") return;
    localStorage.removeItem(key);
  },
};

const store = createRecentGroupsStore(browserStorage, () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("pickleball_recent_groups_changed"));
  }
});

export function saveRecentGroup(group: { id: string; name: string }): void {
  if (typeof window === "undefined") return;
  store.save(group);
}

export function removeRecentGroup(groupId: string): void {
  if (typeof window === "undefined") return;
  store.remove(groupId);
}

export function clearRecentGroups(): void {
  if (typeof window === "undefined") return;
  store.clear();
}

export function subscribeRecentGroups(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};

  const handler = () => callback();
  window.addEventListener("storage", handler);
  window.addEventListener("pickleball_recent_groups_changed", handler);

  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener("pickleball_recent_groups_changed", handler);
  };
}

export function getRecentGroupsSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  return store.getSnapshot();
}

export function getRecentGroups(): RecentGroup[] {
  return store.list();
}
