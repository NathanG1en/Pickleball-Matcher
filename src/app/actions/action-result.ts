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
 * The one boundary for server actions (#227): parse the input, run the handler, and turn
 * anything it throws into a message that is safe for the browser. Application errors keep
 * their message; database and system errors become `fallback` (see publicErrorMessage).
 * The handler returns its own ActionResult, so its early "ok: false" answers are unchanged.
 *
 * Actions stay `export async function` in their "use server" files and call this inside.
 */
export async function runAction<Schema extends z.ZodType, T>(
  input: unknown,
  options: { readonly schema: Schema; readonly invalid: InvalidInput; readonly fallback: string },
  handler: (data: z.infer<Schema>) => Promise<ActionResult<T>>,
): Promise<ActionResult<T>> {
  const parsed = options.schema.safeParse(input);
  if (!parsed.success) return invalidInputResult(parsed.error, options.invalid);
  try {
    return await handler(parsed.data);
  } catch (error) {
    return { ok: false, error: publicErrorMessage(error, options.fallback) };
  }
}
