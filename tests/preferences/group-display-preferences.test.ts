import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  groupDisplayPreferenceFallback,
  readGroupDisplayPreference,
  subscribeGroupDisplayPreference,
  writeGroupDisplayPreference,
} from "@/lib/preferences/group-display-preferences";

const store: Record<string, string> = {};
const listeners = new Map<string, Set<() => void>>();
const fakeWindow = {
  localStorage: {
    getItem: (key: string) => store[key] ?? null,
    setItem: (key: string, value: string) => { store[key] = value; },
  },
  addEventListener: (name: string, fn: () => void) => {
    if (!listeners.has(name)) listeners.set(name, new Set());
    listeners.get(name)!.add(fn);
  },
  removeEventListener: (name: string, fn: () => void) => { listeners.get(name)?.delete(fn); },
  dispatchEvent: (event: Event) => { for (const fn of listeners.get(event.type) ?? []) fn(); return true; },
};

describe("group display preferences", () => {
  beforeEach(() => {
    for (const key of Object.keys(store)) delete store[key];
    listeners.clear();
    vi.stubGlobal("window", fakeWindow);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("defaults to not confirming matchups and showing the first server", () => {
    expect(readGroupDisplayPreference("confirmMatchups", "g1")).toBe(false);
    expect(readGroupDisplayPreference("showFirstServer", "g1")).toBe(true);
    expect(groupDisplayPreferenceFallback("confirmMatchups")).toBe(false);
    expect(groupDisplayPreferenceFallback("showFirstServer")).toBe(true);
  });

  it("uses the defaults on the server", () => {
    vi.unstubAllGlobals();
    expect(readGroupDisplayPreference("confirmMatchups", "g1")).toBe(false);
    expect(readGroupDisplayPreference("showFirstServer", "g1")).toBe(true);
    expect(subscribeGroupDisplayPreference("confirmMatchups", "g1", () => {})).toBeTypeOf("function");
  });

  it("reads the group's value before the browser-wide one, with the same keys as before", () => {
    store["pickleball_confirm_matchups"] = "true";
    expect(readGroupDisplayPreference("confirmMatchups", "g1")).toBe(true);
    store["pickleball_confirm_matchups_g1"] = "false";
    expect(readGroupDisplayPreference("confirmMatchups", "g1")).toBe(false);

    store["pickleball_show_first_server"] = "false";
    expect(readGroupDisplayPreference("showFirstServer", "g1")).toBe(false);
    store["pickleball_show_first_server_g1"] = "anything";
    expect(readGroupDisplayPreference("showFirstServer", "g1")).toBe(true);
  });

  it("writes the group and browser-wide values and tells this tab's subscribers", () => {
    const seen: string[] = [];
    const unsubscribe = subscribeGroupDisplayPreference("showFirstServer", "g1", () => seen.push("g1"));
    subscribeGroupDisplayPreference("showFirstServer", "g2", () => seen.push("g2"));
    subscribeGroupDisplayPreference("confirmMatchups", "g1", () => seen.push("confirm"));

    writeGroupDisplayPreference("showFirstServer", "g1", false);
    expect(store).toEqual({ pickleball_show_first_server_g1: "false", pickleball_show_first_server: "false" });
    expect(seen).toEqual(["g1"]);

    unsubscribe();
    writeGroupDisplayPreference("showFirstServer", "g1", true);
    expect(seen).toEqual(["g1"]);
  });

  it("calls back on a change from another tab", () => {
    const seen: number[] = [];
    subscribeGroupDisplayPreference("confirmMatchups", "g1", () => seen.push(1));
    fakeWindow.dispatchEvent(new Event("storage"));
    expect(seen).toEqual([1]);
  });

  it("ignores storage that throws", () => {
    vi.stubGlobal("window", {
      ...fakeWindow,
      localStorage: { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } },
    });
    expect(readGroupDisplayPreference("showFirstServer", "g1")).toBe(true);
    expect(() => writeGroupDisplayPreference("confirmMatchups", "g1", true)).not.toThrow();
  });
});
