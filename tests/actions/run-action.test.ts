import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { actionErrorResult, domainRefusal, guardAction, invalidInputResult, runAction, whenUniqueViolation } from "@/app/actions/action-result";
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

describe("guardAction (#227)", () => {
  it("returns the handler's result and turns a thrown error into a safe message", async () => {
    expect(await guardAction({ fallback: "Failed to save" }, async () => ({ ok: true, data: 1 })))
      .toEqual({ ok: true, data: 1 });
    expect(await guardAction({ fallback: "Failed to save" }, async () => { throw new DomainError("INVALID_STATE", "Drill not found."); }))
      .toEqual({ ok: false, error: "Drill not found." });
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const dbError = Object.assign(new Error("connection terminated unexpectedly"), { code: "57P01" });
    expect(await guardAction({ fallback: "Failed to save" }, async () => { throw dbError; }))
      .toEqual({ ok: false, error: "Failed to save" });
    spy.mockRestore();
  });
});

describe("onError (#227) answers the errors an action knows before the usual handling", () => {
  const taken = { ok: false as const, error: "A group with this exact name already exists.", fieldErrors: { name: ["This group name is already taken."] } };

  it("answers a unique violation from Postgres or SQLite with the action's own message", () => {
    for (const code of ["23505", "SQLITE_CONSTRAINT_UNIQUE"]) {
      const error = Object.assign(new Error("duplicate key"), { code });
      expect(actionErrorResult(error, { fallback: "Failed to create group", onError: whenUniqueViolation(taken) })).toEqual(taken);
    }
  });

  it("falls through to the usual handling for any other error", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    const onError = whenUniqueViolation(taken);
    expect(actionErrorResult(new DomainError("INVALID_STATE", "Round already started."), { fallback: "Failed", onError }))
      .toEqual({ ok: false, error: "Round already started." });
    expect(actionErrorResult(Object.assign(new Error("connection refused"), { code: "ECONNREFUSED" }), { fallback: "Failed", onError }))
      .toEqual({ ok: false, error: "Failed" });
    spy.mockRestore();
  });

  it("is checked before hideErrorDetails, like the hand-written catch it replaces", () => {
    const options = {
      fallback: "We couldn't create your group right now.",
      hideErrorDetails: true as const,
      onError: (error: unknown) =>
        error instanceof Error && error.message === "Not signed in"
          ? { ok: false as const, error: "Sign in to your player account to create a group." }
          : undefined,
    };
    expect(actionErrorResult(new Error("Not signed in"), options))
      .toEqual({ ok: false, error: "Sign in to your player account to create a group." });
    expect(actionErrorResult(new Error("Something else"), options))
      .toEqual({ ok: false, error: "We couldn't create your group right now." });
  });

  it("gives an invalid-input function the schema's field names", async () => {
    const result = await runAction({ name: "", count: 1 }, {
      schema,
      invalid: (error) => ({ ok: false, error: error.flatten().fieldErrors.name?.[0] ?? "none" }),
      fallback: "Failed",
    }, async () => ({ ok: true }));
    expect(result.ok).toBe(false);
    expect(result).not.toEqual({ ok: false, error: "none" });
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

describe("actionErrorResult modes (#227) match the catch blocks they replace", () => {
  const dbError = Object.assign(new Error("connection refused"), { code: "ECONNREFUSED" });
  const thrown = [new AuthorizationError(), new DomainError("INVALID_STATE", "Round already started."), new Error("Plain."), dbError, "not an error"];

  // Old: `catch { return { ok: false, error: "Unable to add this player." }; }`
  it("hideErrorDetails answers the fallback for everything", () => {
    for (const error of thrown) {
      expect(actionErrorResult(error, { fallback: "Unable to add this player.", hideErrorDetails: true }))
        .toEqual({ ok: false, error: "Unable to add this player." });
    }
  });

  // Old: `if (error instanceof Error && error.name === "AuthorizationError") return U; return F;`
  it("unauthorized plus hideErrorDetails answers U for authorization errors and F otherwise", () => {
    const old = (error: unknown) => error instanceof Error && error.name === "AuthorizationError"
      ? { ok: false, error: "Only the host can add organizers." }
      : { ok: false, error: "Unable to add this organizer." };
    for (const error of thrown) {
      expect(actionErrorResult(error, {
        fallback: "Unable to add this organizer.", unauthorized: "Only the host can add organizers.", hideErrorDetails: true,
      })).toEqual(old(error));
    }
  });

  it("without hideErrorDetails, application messages show and database errors are hidden", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(actionErrorResult(new DomainError("INVALID_STATE", "Round already started."), { fallback: "F" }).error).toBe("Round already started.");
    expect(actionErrorResult(dbError, { fallback: "F" }).error).toBe("F");
    expect(actionErrorResult(new AuthorizationError(), { fallback: "F" }).error).toBe("Not authorized");
    expect(actionErrorResult(new AuthorizationError(), { fallback: "F", unauthorized: "U" }).error).toBe("U");
    vi.restoreAllMocks();
  });
});

describe("refusals about a form field (#288)", () => {
  const fieldRefusal = new DomainError("CONFLICT", "That email is already registered to another account.", { field: "email" });

  it("shows the message beside its field", () => {
    expect(actionErrorResult(fieldRefusal, { fallback: "Failed" })).toEqual({
      ok: false,
      error: "That email is already registered to another account.",
      fieldErrors: { email: ["That email is already registered to another account."] },
    });
  });

  it("stays hidden under hideErrorDetails unless the action opts in with domainRefusal", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(actionErrorResult(fieldRefusal, { fallback: "Failed", hideErrorDetails: true })).toEqual({ ok: false, error: "Failed" });
    expect(actionErrorResult(new DomainError("NOT_FOUND", "Gone."), { fallback: "Failed", hideErrorDetails: true, onError: domainRefusal }))
      .toEqual({ ok: false, error: "Gone." });
    expect(actionErrorResult(new Error("Not signed in"), { fallback: "Failed", hideErrorDetails: true, onError: domainRefusal }))
      .toEqual({ ok: false, error: "Failed" });
    spy.mockRestore();
  });
});
