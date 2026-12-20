import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { invalidInputResult, runAction } from "@/app/actions/action-result";
import { AuthorizationError } from "@/lib/auth/authorize";
import { RepositoryConflictError } from "@/lib/db/postgres-repositories";
import { DomainError } from "@/lib/domain/errors";
import { AppError } from "@/lib/errors/app-error";
import { isUniqueViolation } from "@/lib/errors/unique-violation";
import { PollError } from "@/lib/polls/repository";

vi.mock("server-only", () => ({}));

const schema = z.object({ name: z.string().min(3, "Name is too short."), count: z.number() });
const zodError = schema.safeParse({ name: "x" }).error!;

describe("invalidInputResult (#227) matches the hand-written answers it replaces", () => {
  it("fixed message", () => {
    expect(invalidInputResult(zodError, "Invalid parameters")).toEqual({ ok: false, error: "Invalid parameters" });
  });

  it("fixed message with field errors", () => {
    expect(invalidInputResult(zodError, { message: "Check the form.", fieldErrors: true })).toEqual({
      ok: false, error: "Check the form.", fieldErrors: zodError.flatten().fieldErrors,
    });
  });

  it("first issue, with and without field errors", () => {
    expect(invalidInputResult(zodError, { firstIssue: "Invalid input." })).toEqual({
      ok: false, error: zodError.issues[0]?.message ?? "Invalid input.",
    });
    expect(invalidInputResult(zodError, { firstIssue: "Invalid input.", fieldErrors: true })).toEqual({
      ok: false, error: zodError.issues[0]?.message ?? "Invalid input.", fieldErrors: zodError.flatten().fieldErrors,
    });
    expect(invalidInputResult(zodError, { firstIssue: "Invalid input." }).error).toBe("Name is too short.");
  });

  it("custom answer", () => {
    expect(invalidInputResult(zodError, error => ({ ok: false, error: `${error.issues.length} problems` })))
      .toEqual({ ok: false, error: "2 problems" });
  });
});

describe("runAction (#227)", () => {
  const options = { schema, invalid: "Invalid parameters", fallback: "Failed to save" } as const;

  it("does not call the handler when the input is invalid", async () => {
    const handler = vi.fn();
    expect(await runAction({}, options, handler)).toEqual({ ok: false, error: "Invalid parameters" });
    expect(handler).not.toHaveBeenCalled();
  });

  it("passes parsed data to the handler and returns its result, failures included", async () => {
    expect(await runAction({ name: "abc", count: 1 }, options, async data => ({ ok: true, data: data.count + 1 })))
      .toEqual({ ok: true, data: 2 });
    expect(await runAction({ name: "abc", count: 1 }, options, async () => ({ ok: false, error: "Already taken." })))
      .toEqual({ ok: false, error: "Already taken." });
  });

  it.each([
    ["DomainError", new DomainError("INVALID_STATE", "Round already started.")],
    ["AuthorizationError", new AuthorizationError()],
    ["PollError", new PollError("Poll not found.", 404)],
    ["RepositoryConflictError", new RepositoryConflictError()],
    ["plain Error", new Error("Open play session not found.")],
  ])("shows a thrown %s message unchanged", async (_label, error) => {
    expect(await runAction({ name: "abc", count: 1 }, options, async () => { throw error; }))
      .toEqual({ ok: false, error: error.message });
  });

  it("hides database errors behind the fallback", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const dbError = Object.assign(new Error('duplicate key value violates unique constraint "groups_name_key"'), { code: "23505" });
    expect(await runAction({ name: "abc", count: 1 }, options, async () => { throw dbError; }))
      .toEqual({ ok: false, error: "Failed to save" });
    spy.mockRestore();
  });
});

describe("one application error model (#227)", () => {
  it("every application error is an AppError, keeps its name, and carries an HTTP status", () => {
    const cases: [Error, string, number][] = [
      [new DomainError("NOT_FOUND", "Session not found."), "DomainError", 404],
      [new DomainError("INVALID_STATE", "x"), "DomainError", 400],
      [new AuthorizationError(), "AuthorizationError", 403],
      [new PollError("Poll not found.", 404), "PollError", 404],
      [new RepositoryConflictError(), "RepositoryConflictError", 409],
    ];
    for (const [error, name, status] of cases) {
      expect(error).toBeInstanceOf(AppError);
      expect(error.name).toBe(name);
      expect((error as AppError).httpStatus).toBe(status);
    }
  });

  it("recognises unique violations from Postgres and SQLite only", () => {
    expect(isUniqueViolation({ code: "23505" })).toBe(true);
    expect(isUniqueViolation({ code: "SQLITE_CONSTRAINT_UNIQUE" })).toBe(true);
    expect(isUniqueViolation({ code: "23503" })).toBe(false);
    expect(isUniqueViolation(new Error("23505"))).toBe(false);
    expect(isUniqueViolation(null)).toBe(false);
  });
});
