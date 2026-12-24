import { describe, expect, it } from "vitest";

import { parseQuickPasteList } from "@/lib/domain/player-import";
import type { PlayerRecord } from "@/lib/domain/types";
import {
  buildImportPreviewRows,
  buildImportRosterIndex,
  formatImportResultMessage,
  isAlreadyImported,
  type ResolvedImportAccount,
} from "@/lib/players/import-preview";

const roster: PlayerRecord[] = [
  { id: "p1", groupId: "g", name: "Ann Member", active: true, initialRating: 1000, rating: 1100, ratedGamesPlayed: 3, accountId: "acc_ann" },
  { id: "p2", groupId: "g", name: "Gus Guest", active: true, initialRating: 1000, rating: 1000, ratedGamesPlayed: 1, accountId: null, gender: "male" },
  { id: "p3", groupId: "g", name: "Sid Session", active: true, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, accountId: null },
];
const resolved: Record<string, ResolvedImportAccount | null> = {
  ann: { username: "ann", accountId: "acc_ann", name: "Ann Member", rating: 1100, alreadyInGroup: true, isRestricted: false },
  new: { username: "new", accountId: "acc_new", name: "", alreadyInGroup: false, isRestricted: true },
  ghost: null,
};

function preview(text: string, isSessionImport: boolean) {
  const index = buildImportRosterIndex(roster, isSessionImport ? new Set(["p1", "p3"]) : undefined);
  return buildImportPreviewRows(parseQuickPasteList(text), resolved, {
    index,
    isSessionImport,
    fallbackRating: 3.5,
    fallbackGender: null,
  });
}

const status = (rows: ReturnType<typeof preview>) => rows.map((r) => [r.name, r.status, r.statusMessage, r.selected]);

describe("import preview (#291)", () => {
  it("checks roster imports against the roster and the list itself", () => {
    expect(status(preview("@ann\n@new\n@new\n@ghost\nGus Guest\nAnn Member\nFresh Face\nfresh face", false))).toEqual([
      ["Ann Member", "already_in_roster", "Already on roster", false],
      ["@new", "ready", null, true],
      ["@new", "duplicate_in_list", "Duplicate in list", false],
      ["@ghost", "invalid", "Account @ghost not found", false],
      ["Gus Guest", "already_in_roster", "Guest already in group", false],
      ["Ann Member", "ready", "Same name as group member", true],
      ["Fresh Face", "ready", null, true],
      ["fresh face", "duplicate_in_list", "Duplicate in list", false],
    ]);
  });

  it("checks session imports against who is checked in, reusing roster guests", () => {
    const rows = preview("@ann\nGus Guest\nSid Session\nGus Guest", true);
    expect(status(rows)).toEqual([
      ["Ann Member", "already_in_roster", "Already in session", false],
      ["Gus Guest", "ready", "Guest already in group · will check in", true],
      ["Sid Session", "already_in_roster", "Already in session", false],
      ["Gus Guest", "duplicate_in_list", "Duplicate in list", false],
    ]);
    expect(rows[1]).toMatchObject({ reusesExistingGuest: true, existingGroupMatch: true, gender: "male" });
  });

  it("marks a group member being checked in to a session", () => {
    const index = buildImportRosterIndex(roster, new Set(["p3"]));
    const [row] = buildImportPreviewRows(parseQuickPasteList("@ann"), resolved, { index, isSessionImport: true, fallbackRating: 3.5, fallbackGender: null });
    expect(row).toMatchObject({ status: "ready", statusMessage: "In group · will check in", existingGroupMatch: true });
  });

  it("tells whether a player from another group is already here", () => {
    const index = buildImportRosterIndex(roster, new Set(["p1", "p3"]));
    expect(isAlreadyImported({ accountId: "acc_x", name: "X", alreadyInGroup: true }, index, false)).toBe(true);
    expect(isAlreadyImported({ accountId: "acc_ann", name: "Ann", alreadyInGroup: true }, index, true)).toBe(true);
    expect(isAlreadyImported({ accountId: null, name: "sid session", alreadyInGroup: true }, index, true)).toBe(true);
    expect(isAlreadyImported({ accountId: null, name: "Gus Guest", alreadyInGroup: true }, index, true)).toBe(false);
  });

  it("summarizes the result for the roster or a session", () => {
    expect(formatImportResultMessage(0, 2, false)).toBe("All selected players are already on the roster.");
    expect(formatImportResultMessage(0, 2, true)).toBe("All selected players are already in this session.");
    expect(formatImportResultMessage(1, 0, false)).toBe("Imported 1 player.");
    expect(formatImportResultMessage(3, 1, true)).toBe("Added 3 players to session (1 skipped).");
  });
});
