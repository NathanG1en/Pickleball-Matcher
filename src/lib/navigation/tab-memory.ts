export type NavTabId = "home" | "groups" | "players" | "training" | "profile";

export const NAV_TAB_ROOTS: Record<NavTabId, string> = {
  home: "/",
  groups: "/players/groups",
  players: "/players/find",
  training: "/training",
  profile: "/players",
};

export type TabPathMap = Partial<Record<NavTabId, string>>;

const STORAGE_KEY = "pickleball_nav_tab_paths";
const VALID_TAB_IDS = new Set<NavTabId>(["home", "groups", "players", "training", "profile"]);

/**
 * Determine which top-level navigation tab owns the given pathname.
 */
export function getActiveNavTab(pathname: string, ownUsername?: string | null): NavTabId | null {
  if (pathname === "/") return "home";

  if (
    pathname.startsWith("/players/groups") ||
    pathname === "/setup" ||
    pathname.startsWith("/g/")
  ) {
    return "groups";
  }

  if (pathname.startsWith("/training")) return "training";
  if (pathname.startsWith("/players/find")) return "players";
  if (pathname.startsWith("/guests/")) return "players";
  if (pathname === "/players") return "profile";

  if (pathname.startsWith("/players/")) {
    const rawSegment = pathname.slice("/players/".length).split("/")[0] ?? "";
    let viewedUsername = "";
    try {
      viewedUsername = decodeURIComponent(rawSegment).replace(/^@/, "").trim().toLowerCase();
    } catch {
      viewedUsername = rawSegment.replace(/^@/, "").trim().toLowerCase();
    }
    if (viewedUsername && ownUsername && viewedUsername === ownUsername.trim().toLowerCase()) {
      return "profile";
    }
    if (viewedUsername) {
      return "players";
    }
  }

  return null;
}

function isValidRelativePath(path: unknown): path is string {
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//");
}

/**
 * Resolve the destination href for a navbar tab.
 * - Clicking an inactive tab returns to its last visited subpage (or root if none).
 * - Clicking the currently active tab resets to its root page.
 */
export function resolveTabHref(
  tabId: NavTabId,
  activeTabId: NavTabId | null,
  rememberedPaths: TabPathMap,
): string {
  const rootHref = NAV_TAB_ROOTS[tabId];
  if (tabId === activeTabId) {
    return rootHref;
  }
  const remembered = rememberedPaths[tabId];
  return isValidRelativePath(remembered) ? remembered : rootHref;
}

/**
 * Record the current URL for the active tab without mutating if unchanged.
 */
export function recordActiveTabPath(
  rememberedPaths: TabPathMap,
  activeTabId: NavTabId | null,
  currentFullPath: string,
): TabPathMap {
  if (!activeTabId || !isValidRelativePath(currentFullPath)) {
    return rememberedPaths;
  }
  if (rememberedPaths[activeTabId] === currentFullPath) {
    return rememberedPaths;
  }
  return {
    ...rememberedPaths,
    [activeTabId]: currentFullPath,
  };
}

/**
 * Reset a tab's remembered path back to its root URL.
 */
export function resetTabPath(rememberedPaths: TabPathMap, tabId: NavTabId): TabPathMap {
  const rootHref = NAV_TAB_ROOTS[tabId];
  if (rememberedPaths[tabId] === rootHref || rememberedPaths[tabId] === undefined) {
    return rememberedPaths;
  }
  return {
    ...rememberedPaths,
    [tabId]: rootHref,
  };
}

const TAB_PATHS_EVENT = "pickleball_nav_tab_paths_changed";
export const TAB_URL_UPDATED_EVENT = "pickleball_tab_url_updated";

// Keep remembered tab paths strictly in memory for the current app boot so
// starting or reloading the app always begins from clean tab roots.
let inMemoryTabPathsSnapshot = "{}";
const tabPathListeners = new Set<() => void>();

if (typeof window !== "undefined") {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage restrictions
  }
}

function notifyTabPathListeners(): void {
  for (const listener of tabPathListeners) {
    listener();
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(TAB_PATHS_EVENT));
  }
}

/**
 * Update a single query parameter in the browser URL via replaceState and notify
 * ResponsiveNavigation so the active navbar tab remembers the updated subtab URL.
 */
export function replaceQueryParam(key: string, value: string | null): void {
  if (typeof window === "undefined") return;
  const params = new URLSearchParams(window.location.search);
  if (value === null) {
    params.delete(key);
  } else {
    params.set(key, value);
  }
  const query = params.toString();
  const nextUrl = query ? `${window.location.pathname}?${query}` : window.location.pathname;
  window.history.replaceState(null, "", nextUrl);
  window.dispatchEvent(new Event(TAB_URL_UPDATED_EVENT));
}

export function parseRememberedTabPaths(raw: string): TabPathMap {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};

    const result: TabPathMap = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (VALID_TAB_IDS.has(key as NavTabId) && isValidRelativePath(value)) {
        result[key as NavTabId] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function getRememberedTabPathsSnapshot(): string {
  return inMemoryTabPathsSnapshot;
}

export function subscribeRememberedTabPaths(callback: () => void): () => void {
  tabPathListeners.add(callback);
  return () => {
    tabPathListeners.delete(callback);
  };
}

export function loadRememberedTabPaths(): TabPathMap {
  return parseRememberedTabPaths(inMemoryTabPathsSnapshot);
}

export function saveRememberedTabPaths(paths: TabPathMap): void {
  const nextSnapshot = JSON.stringify(paths);
  if (nextSnapshot === inMemoryTabPathsSnapshot) return;
  inMemoryTabPathsSnapshot = nextSnapshot;
  notifyTabPathListeners();
}

export function clearRememberedTabPaths(): void {
  if (inMemoryTabPathsSnapshot !== "{}") {
    inMemoryTabPathsSnapshot = "{}";
    notifyTabPathListeners();
  }
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

