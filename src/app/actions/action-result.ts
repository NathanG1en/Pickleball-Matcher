import type { z } from "zod";
import { DomainError } from "@/lib/domain/errors";
import { publicErrorMessage } from "@/lib/errors/public-error";
import { isUniqueViolation } from "@/lib/errors/unique-violation";

export type ActionFailure = { ok: false; error: string; fieldErrors?: Record<string, string[]> };
export type ActionResult<T = void> = { ok: true; data: T } | ActionFailure;

/**
 * How an action answers input that fails its schema. Each form returns exactly what the
 * hand-written actions returned before #227:
 * - a string: that message;
 * - `{ message, fieldErrors: true }`: the message plus zod's flattened field errors;
 * - `{ firstIssue: fallback }`: the first zod issue's message, else the fallback
 *   (with `fieldErrors: true`, plus the field errors);
 * - a function: any other answer, built from the zod error.
 */
export type InvalidInput<T = unknown> =
  | string
  | { readonly message: string; readonly fieldErrors: true }
  | { readonly firstIssue: string; readonly fieldErrors?: true }
  | ((error: z.ZodError<T>) => ActionFailure);

export function invalidInputResult<T>(error: z.ZodError<T>, invalid: InvalidInput<T>): ActionFailure {
  if (typeof invalid === "string") return { ok: false, error: invalid };
  if (typeof invalid === "function") return invalid(error);
  const message = "firstIssue" in invalid ? error.issues[0]?.message ?? invalid.firstIssue : invalid.message;
  return invalid.fieldErrors
    ? { ok: false, error: message, fieldErrors: error.flatten().fieldErrors as Record<string, string[]> }
    : { ok: false, error: message };
}

/**
 * How an action turns a thrown error into its answer.
 * - `fallback`: the message for database and system errors (always hidden from the browser).
 * - `unauthorized`: the message when an AuthorizationError is thrown, instead of "Not authorized".
 * - `hideErrorDetails: true`: answer `fallback` for every other error too, application errors
 *   included, and log each one on the server. Some actions were written this way before
 *   #227; this keeps their messages.
 * - `onError`: checked before all of the above. Return an answer for an error this action
 *   knows (such as a duplicate name), or undefined for the usual handling.
 */
export type ActionErrorOptions = {
  readonly fallback: string;
  readonly unauthorized?: string;
  readonly hideErrorDetails?: true;
  readonly onError?: (error: unknown) => ActionFailure | undefined;
};

/** An `onError` that answers a unique-constraint violation (a name or email taken in a race). */
export function whenUniqueViolation(answer: ActionFailure): (error: unknown) => ActionFailure | undefined {
  return (error) => (isUniqueViolation(error) ? answer : undefined);
}

/**
 * The answer for a service refusal (#289): its message, beside its field when it names one.
 * Actions with `hideErrorDetails` pass this as (or inside) `onError` to show refusals anyway.
 */
export function domainRefusal(error: unknown): ActionFailure | undefined {
  if (!(error instanceof DomainError)) return undefined;
  return error.field
    ? { ok: false, error: error.message, fieldErrors: { [error.field]: [error.message] } }
    : { ok: false, error: error.message };
}

export function actionErrorResult(error: unknown, options: ActionErrorOptions): ActionFailure {
  const known = options.onError?.(error);
  if (known) return known;
  const refusal = !options.hideErrorDetails && error instanceof DomainError && error.field ? domainRefusal(error) : undefined;
  if (refusal) return refusal;
  if (options.unauthorized !== undefined && error instanceof Error && error.name === "AuthorizationError") {
    return { ok: false, error: options.unauthorized };
  }
  if (options.hideErrorDetails) {
    // Every error is hidden in this mode, so log every one: none should vanish without a trace.
    console.error("[server] Action failed:", error);
    return { ok: false, error: options.fallback };
  }
  return { ok: false, error: publicErrorMessage(error, options.fallback) };
}

/**
 * The one boundary for server actions (#227): parse the input, run the handler, and turn
 * anything it throws into a message that is safe for the browser (see ActionErrorOptions).
 * The handler returns its own result, so its early "ok: false" answers are unchanged.
 *
 * Actions stay `export async function` in their "use server" files and call this inside.
 */
export async function runAction<Schema extends z.ZodType, Result extends { ok: boolean }>(
  input: unknown,
  options: { readonly schema: Schema; readonly invalid: InvalidInput<z.output<Schema>> } & ActionErrorOptions,
  handler: (data: z.infer<Schema>) => Promise<Result>,
): Promise<Result | ActionFailure> {
  const parsed = options.schema.safeParse(input);
  if (!parsed.success) return invalidInputResult(parsed.error, options.invalid);
  const data = parsed.data;
  return guardAction(options, () => handler(data));
}

/**
 * runAction without a schema, for actions that check their own arguments: anything the
 * handler throws becomes a safe message (see ActionErrorOptions).
 */
export async function guardAction<Result extends { ok: boolean }>(
  options: ActionErrorOptions,
  handler: () => Promise<Result>,
): Promise<Result | ActionFailure> {
  try {
    return await handler();
  } catch (error) {
    return actionErrorResult(error, options);
  }
}
