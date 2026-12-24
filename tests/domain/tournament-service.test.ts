import { beforeEach, describe, expect, it } from "vitest";

import { DomainError } from "@/lib/domain/errors";
import { TournamentService } from "@/lib/domain/tournament-service";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

const NOW = new Date(2026, 5, 10, 9, 0, 0);
const LATER = new Date(2026, 5, 10, 10, 0, 0);

const player = (id: string, name: string, gender: "male" | "female") =>
  ({ id, groupId: "g1", name, initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, gender });

describe("TournamentService", () => {
  let repository: InMemoryRepositories;
  let service: TournamentService;
  let clock: Date;

  beforeEach(() => {
    repository = new InMemoryRepositories({
      groups: [{ id: "g1", name: "Group", createdAt: NOW }, { id: "g2", name: "Other", createdAt: NOW }],
      players: [player("p1", "Ann", "female"), player("p2", "Bob", "male"), player("p3", "Cal", "male"), player("p4", "Dee", "female")],
      tournaments: [],
    });
    clock = NOW;
    let id = 0;
    service = new TournamentService(repository, {
      now: () => clock,
      nextId: (prefix, length) => `${prefix}_${String(++id).padStart(length, "0")}`,
    });
  });

  const createSingles = () =>
    service.create({ groupId: "g1", name: "Cup", divisions: ["mens_singles"], playerIds: ["p1", "p2", "p3", "p4"] });

  it("creates a bracket tournament with an id of the requested length and saves it", async () => {
    const tournament = await createSingles();

    expect(tournament.id).toBe("tr_000000000001");
    expect(tournament).toMatchObject({ groupId: "g1", status: "active", divisions: ["mens_singles"], createdAt: NOW });
    expect(tournament.brackets.mens_singles).toBeDefined();
    expect(await repository.getTournament(tournament.id)).toEqual(tournament);
  });

  it("saves gender overrides with the tournament", async () => {
    await service.create({
      groupId: "g1", name: "Cup", divisions: ["womens_singles"], playerIds: ["p1", "p2", "p4"], playerGenders: { p2: "female" },
    });

    const roster = await repository.listPlayers("g1");
    expect(roster.find((p) => p.id === "p2")?.gender).toBe("female");
  });

  it("refuses a division without enough entrants and leaves the roster and tournaments untouched", async () => {
    const attempt = service.create({
      groupId: "g1", name: "Cup", divisions: ["womens_singles"], playerIds: ["p1", "p2", "p3"], playerGenders: { p1: "male" },
    });

    await expect(attempt).rejects.toThrow("Women's Singles needs at least 2 eligible entrants");
    await expect(attempt).rejects.toBeInstanceOf(DomainError);
    expect(await repository.listTournaments("g1")).toEqual([]);
    expect((await repository.listPlayers("g1")).find((p) => p.id === "p1")?.gender).toBe("female");
  });

  it("refuses fewer than two players", async () => {
    await expect(service.create({ groupId: "g1", name: "Cup", divisions: ["mens_singles"], playerIds: ["p2"] }))
      .rejects.toThrow("At least 2 players are required to create a tournament.");
  });

  it("treats another group's tournament as not found", async () => {
    const tournament = await createSingles();

    await expect(service.rename({ groupId: "g2", tournamentId: tournament.id }, "Stolen"))
      .rejects.toMatchObject({ code: "NOT_FOUND", message: "Tournament not found" });
    expect((await repository.getTournament(tournament.id))?.name).toBe("Cup");
  });

  it("refuses a division the tournament does not have", async () => {
    const tournament = await createSingles();

    await expect(service.reshuffleDivision({ groupId: "g1", tournamentId: tournament.id }, "mixed_doubles"))
      .rejects.toThrow("Division bracket not found");
  });

  it("stamps updatedAt on every change", async () => {
    const tournament = await createSingles();
    clock = LATER;

    const updated = await service.setStatus({ groupId: "g1", tournamentId: tournament.id }, "completed");

    expect(updated).toMatchObject({ status: "completed", createdAt: NOW, updatedAt: LATER });
    expect(await repository.getTournament(tournament.id)).toEqual(updated);
  });

  describe("team tournaments", () => {
    const createTeams = () => service.createTeamTournament({
      groupId: "g1",
      name: "Dual",
      scoringType: "games_won",
      teams: [
        { name: "Red", color: "#ef4444", pairPlayerIds: [["p1", "p2"]], soloPlayerIds: [] },
        { name: "Blue", color: "#3b82f6", pairPlayerIds: [["p3", "p4"]], soloPlayerIds: [] },
      ],
    });

    it("creates pairs and teams with generated ids", async () => {
      const tournament = await createTeams();

      expect(tournament.teamData?.pairs.map((pair) => pair.id)).toEqual(["pair_00000001", "pair_00000002"]);
      expect(tournament.teamData?.teams.map((team) => [team.id, team.pairIds])).toEqual([
        ["team_1", ["pair_00000001"]],
        ["team_2", ["pair_00000002"]],
      ]);
      expect(tournament.teamData?.lines.length).toBeGreaterThan(0);
    });

    it("marks a line in progress with one score and completed with both", async () => {
      const tournament = await createTeams();
      const lineId = tournament.teamData!.lines[0]!.id;
      const ref = { groupId: "g1", tournamentId: tournament.id, lineId };

      const halfway = await service.updateTeamLine({ ...ref, team1Score: 3, team2Score: null });
      expect(halfway.teamData?.lines[0]?.status).toBe("in_progress");

      const done = await service.updateTeamLine({ ...ref, team1Score: 11, team2Score: 7 });
      expect(done.teamData?.lines[0]).toMatchObject({ team1Score: 11, team2Score: 7, status: "completed" });
    });

    it("adds a line numbered after the existing ones", async () => {
      const tournament = await createTeams();
      const before = tournament.teamData!.lines.length;

      const updated = await service.addTeamLine({
        groupId: "g1", tournamentId: tournament.id, name: "Tiebreaker", type: "singles", team1PlayerIds: ["p1"], team2PlayerIds: ["p3"],
      });

      expect(updated.teamData?.lines.at(-1)).toMatchObject({ lineNumber: before + 1, name: "Tiebreaker", status: "pending" });
    });

    it("refuses team changes on a bracket tournament", async () => {
      const bracket = await createSingles();

      await expect(service.addTeamLine({
        groupId: "g1", tournamentId: bracket.id, name: "Extra", type: "singles", team1PlayerIds: ["p1"], team2PlayerIds: ["p3"],
      })).rejects.toThrow("Team tournament not found");
    });
  });
});
