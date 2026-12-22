import { afterEach, describe, expect, it, vi } from "vitest";
import postgres from "postgres";
import { setTestDependencies } from "@/lib/server/dependencies";

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return { ...actual, requireOrganizer: vi.fn(async () => null) };
});

import { startSessionAction } from "@/app/actions/sessions";
import { AuthorizationError } from "@/lib/auth/authorize";
import { RepositoryConflictError } from "@/lib/db/postgres-repositories";
import { DomainError } from "@/lib/domain/errors";
import { isInfrastructureError, publicErrorMessage } from "@/lib/errors/public-error";
import { PollError } from "@/lib/polls/repository";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

function postgresError() {
  return new postgres.PostgresError({
    message: 'duplicate key value violates unique constraint "player_accounts_username_key"',
    code: "23505", severity: "ERROR", detail: "Key (username)=(someone) already exists.",
  } as unknown as string);
}

function systemError() {
  return Object.assign(new Error("connect ECONNREFUSED 10.0.0.12:5432"), {
    code: "ECONNREFUSED", errno: -61, syscall: "connect",
  });
}

describe("publicErrorMessage (#221)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("returns application error messages unchanged", () => {
    for (const error of [
      new Error("Session not found."),
      new DomainError("INVALID_STATE", "The session has ended."),
      new AuthorizationError(),
      new PollError("Voting has closed.", 409),
      new RepositoryConflictError(),
    ]) {
      expect(isInfrastructureError(error)).toBe(false);
      expect(publicErrorMessage(error, "fallback")).toBe(error.message);
    }
  });

  it("hides database, driver and system errors behind the fallback and logs them", () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const connection = Object.assign(new Error("write CONNECTION_CLOSED db.internal:5432"), { code: "CONNECTION_CLOSED" });
    for (const error of [postgresError(), systemError(), connection]) {
      expect(isInfrastructureError(error)).toBe(true);
      expect(publicErrorMessage(error, "Failed to start session")).toBe("Failed to start session");
    }
    expect(log).toHaveBeenCalledTimes(3);
  });

  it("uses the fallback for non-Error values, as before", () => {
    expect(publicErrorMessage("boom", "fallback")).toBe("fallback");
  });
});

describe("server actions never return raw database errors (#221)", () => {
  afterEach(() => setTestDependencies(null));

  const input = { groupId: "grp_1", courtCount: 1, playerIds: ["p1", "p2", "p3", "p4"], idempotencyKey: "11111111-1111-4111-8111-111111111111" };

  it("masks a database error with the action's existing fallback", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const repository = new InMemoryRepositories();
    vi.spyOn(repository, "listPlayers").mockRejectedValue(postgresError());
    setTestDependencies({ repository });
    const result = await startSessionAction(input);
    expect(result).toEqual({ ok: false, error: "Failed to start session" });
    expect(JSON.stringify(result)).not.toContain("player_accounts_username_key");
  });

  it("still returns intentional messages verbatim", async () => {
    const repository = new InMemoryRepositories();
    vi.spyOn(repository, "listPlayers").mockRejectedValue(new Error("Group not found"));
    setTestDependencies({ repository });
    expect(await startSessionAction(input)).toEqual({ ok: false, error: "Group not found" });
  });
});
