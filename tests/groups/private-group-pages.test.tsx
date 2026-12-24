import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import GroupPlayersPage from "@/app/g/[groupId]/players/page";
import TournamentDetailPage from "@/app/g/[groupId]/tournaments/[tournamentId]/page";
import { setTestDependencies } from "@/lib/server/dependencies";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(`REDIRECT:${url}`); },
  useRouter: () => ({}),
}));

let signedInAs: string | null = null;
vi.mock("@/app/actions/action-context", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/app/actions/action-context")>()),
  getActivePlayerAccountId: async () => signedInAs,
  getActiveGuestPlayerId: async () => null,
}));

const NOW = new Date("2026-12-01T12:00:00Z");

describe("what group pages send to the browser", () => {
  let repository: InMemoryRepositories;

  beforeEach(async () => {
    const roster = (groupId: string) => [
      { id: `${groupId}_host`, groupId, name: "Host", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: "acc_host" },
      { id: `${groupId}_member`, groupId, name: "Member", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: "acc_member" },
    ];
    repository = new InMemoryRepositories({
      groups: [
        { id: "grp_private", name: "Private", createdAt: NOW, isPublic: false, ownerAccountId: "acc_host" },
        { id: "grp_public", name: "Public", createdAt: NOW, isPublic: true, ownerAccountId: "acc_host" },
      ],
      players: [...roster("grp_private"), ...roster("grp_public")],
    });
    for (const groupId of ["grp_private", "grp_public"]) {
      await repository.createPlayer(
        { id: `${groupId}_guest`, groupId, name: "Gail Guest", active: true, guestShareToken: "made-up-share-token" },
        { initialRating: 1000 },
      );
      await repository.createTournament({
        id: `trn_${groupId}`, groupId, name: "Cup", format: "team_dual", status: "active", divisions: [], brackets: {}, createdAt: NOW, updatedAt: NOW,
      });
    }
    setTestDependencies({ repository });
  });
  afterEach(() => setTestDependencies(null));

  const tournament = (groupId: string) =>
    TournamentDetailPage({ params: Promise.resolve({ groupId, tournamentId: `trn_${groupId}` }) });

  it("keeps a private group's tournament to its own people", async () => {
    signedInAs = null;
    await expect(tournament("grp_private")).rejects.toThrow(
      "REDIRECT:/player-login?next=%2Fg%2Fgrp_private%2Ftournaments%2Ftrn_grp_private",
    );
    signedInAs = "acc_stranger";
    await expect(tournament("grp_private")).rejects.toThrow("REDIRECT:/players");
    for (const insider of ["acc_member", "acc_host"]) {
      signedInAs = insider;
      expect(JSON.stringify(await tournament("grp_private"))).toContain("Gail Guest");
    }
  });

  it("leaves a public group's tournament open, without guest share links", async () => {
    signedInAs = null;
    const sent = JSON.stringify(await tournament("grp_public"));
    expect(sent).toContain("Gail Guest");
    expect(sent).not.toContain("made-up-share-token");
  });

  it("sends guest share links on the roster page to organizers only", async () => {
    const roster = async () => JSON.stringify(await GroupPlayersPage({ params: Promise.resolve({ groupId: "grp_public" }) }));
    for (const viewer of [null, "acc_stranger", "acc_member"]) {
      signedInAs = viewer;
      expect(await roster()).not.toContain("made-up-share-token");
    }
    signedInAs = "acc_host";
    expect(await roster()).toContain("made-up-share-token");
  });
});
