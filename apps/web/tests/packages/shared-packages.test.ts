import { describe, expect, it, vi } from "vitest";

import {
  createMemoryStorage,
  createRecentGroupsStore,
  eloToDupr,
  formatDupr,
} from "@relly/core";
import { colors, interactiveShadows, radii, typography } from "@relly/design-tokens";

describe("shared monorepo packages", () => {
  it("exports Relly design tokens matching DESIGN.md", () => {
    expect(colors.canvas).toBe("#f7f4ee");
    expect(colors.surface).toBe("#FFFDF7");
    expect(colors.ink).toBe("#000000");
    expect(colors.accent).toBe("#ccff00");
    expect(radii.control).toBe(12);
    expect(radii.card).toBe(16);
    expect(interactiveShadows.sm).toEqual({ offsetX: 2, offsetY: 2, color: "#000000" });
    expect(typography.families.sans).toBe("Plus Jakarta Sans");
    expect(typography.families.display).toBe("Barlow Condensed");
    expect(typography.families.mono).toBe("JetBrains Mono");
    expect(typography.minInputFontSize).toBe(16);
  });

  it("provides pure rating helpers and cross-platform KeyValueStorage adapter", () => {
    expect(formatDupr(1000)).toBe("3.5");
    expect(eloToDupr(1000)).toBe(3.5);

    const storage = createMemoryStorage();
    const onChange = vi.fn();
    const store = createRecentGroupsStore(storage, onChange);

    store.save({ id: "g1", name: "Tuesday Crew" }, 1000);
    store.save({ id: "g2", name: "Sunday Open" }, 2000);
    expect(store.list()).toEqual([
      { id: "g2", name: "Sunday Open", visitedAt: 2000 },
      { id: "g1", name: "Tuesday Crew", visitedAt: 1000 },
    ]);
    expect(onChange).toHaveBeenCalledTimes(2);

    store.remove("g2");
    expect(store.list()).toHaveLength(1);
    expect(store.list()[0]?.id).toBe("g1");

    store.clear();
    expect(store.list()).toEqual([]);
  });
});
