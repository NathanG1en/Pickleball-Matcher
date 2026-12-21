import type { z } from "zod";
import { publicErrorMessage } from "@/lib/errors/public-error";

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
export type InvalidInput =
  | string
  | { readonly message: string; readonly fieldErrors: true }
  | { readonly firstIssue: string; readonly fieldErrors?: true }
  | ((error: z.ZodError) => ActionFailure);

export function invalidInputResult(error: z.ZodError, invalid: InvalidInput): ActionFailure {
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
 *   included. Some actions were written this way before #227; this keeps their messages.
 */
export type ActionErrorOptions = {
  readonly fallback: string;
  readonly unauthorized?: string;
  readonly hideErrorDetails?: true;
};

export function actionErrorResult(error: unknown, options: ActionErrorOptions): ActionFailure {
  if (options.unauthorized !== undefined && error instanceof Error && error.name === "AuthorizationError") {
    return { ok: false, error: options.unauthorized };
  }
  const message = publicErrorMessage(error, options.fallback);
  return { ok: false, error: options.hideErrorDetails ? options.fallback : message };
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
  options: { readonly schema: Schema; readonly invalid: InvalidInput } & ActionErrorOptions,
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
