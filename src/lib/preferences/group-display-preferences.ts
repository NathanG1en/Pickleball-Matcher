/**
 * The two session display preferences a signed-out organizer keeps in this browser, per group with
 * a browser-wide fallback: whether to confirm matchups before a round starts, and whether to show
 * which team serves first. A signed-in organizer's saved account preferences take their place.
 */
export type GroupDisplayPreference = "confirmMatchups" | "showFirstServer";

const SETTINGS: Record<
  GroupDisplayPreference,
  { readonly storageKey: string; readonly eventPrefix: string; readonly fallback: boolean; readonly parse: (stored: string) => boolean }
> = {
  confirmMatchups: {
    storageKey: "pickleball_confirm_matchups",
    eventPrefix: "pickleball_confirm_matchups_changed",
    fallback: false,
    parse: (stored) => stored === "true",
  },
  showFirstServer: {
    storageKey: "pickleball_show_first_server",
    eventPrefix: "pickleball_show_first_server_changed",
    fallback: true,
    parse: (stored) => stored !== "false",
  },
};

/** The default, used on the server and when nothing is stored. */
export function groupDisplayPreferenceFallback(preference: GroupDisplayPreference): boolean {
  return SETTINGS[preference].fallback;
}

/** The group's stored value, else the browser-wide one, else the default. */
export function readGroupDisplayPreference(preference: GroupDisplayPreference, groupId: string): boolean {
  const { storageKey, fallback, parse } = SETTINGS[preference];
  if (typeof window === "undefined") return fallback;
  try {
    const groupVal = window.localStorage.getItem(`${storageKey}_${groupId}`);
    if (groupVal !== null) return parse(groupVal);
    const globalVal = window.localStorage.getItem(storageKey);
    if (globalVal !== null) return parse(globalVal);
  } catch {
    // localStorage unavailable
  }
  return fallback;
}

/** Calls back when the value changes in this tab (see the write below) or another. */
export function subscribeGroupDisplayPreference(
  preference: GroupDisplayPreference,
  groupId: string,
  callback: () => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = () => callback();
  const eventName = `${SETTINGS[preference].eventPrefix}_${groupId}`;
  window.addEventListener("storage", handler);
  window.addEventListener(eventName, handler);
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(eventName, handler);
  };
}

/** Stores the value for the group and as the browser-wide fallback, and tells this tab's readers. */
export function writeGroupDisplayPreference(preference: GroupDisplayPreference, groupId: string, value: boolean): void {
  const { storageKey, eventPrefix } = SETTINGS[preference];
  try {
    window.localStorage.setItem(`${storageKey}_${groupId}`, String(value));
    window.localStorage.setItem(storageKey, String(value));
    window.dispatchEvent(new Event(`${eventPrefix}_${groupId}`));
  } catch {
    // localStorage unavailable
  }
}
