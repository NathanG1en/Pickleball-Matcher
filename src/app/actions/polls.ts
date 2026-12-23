"use server";

import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { guardAction, type ActionResult } from "@/app/actions/action-result";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import { serializePollDetails } from "@/lib/polls/details";
import { PollError } from "@/lib/polls/errors";
import {
  addCourtPollOption,
  confirmCourtPoll,
  createCourtPoll,
  deleteCourtPoll,
  deleteCourtPollTimeSuggestion,
  publishCourtPoll,
  submitCourtPollResponse,
  suggestCourtPollTime,
  toggleCourtPollTimeVote,
  type PollServiceDeps,
} from "@/lib/polls/service";
import type { NotificationDispatchSummary, SerializedCourtPollDetails } from "@/lib/polls/types";
import { optionalTimeZoneSchema } from "@/lib/polls/validation";

// Court poll mutations (#235). These replace the /api/polls POST/PUT/DELETE routes and
// answer exactly what those routes did: "Sign in required." when signed out, a PollError's
// own message, and the action's fallback for anything else (logged on the server). Input
// is validated by the poll service, as it was behind the routes.
//
// The read-only lookups (/api/polls/places and /api/polls/weather) stay route handlers:
// the client runs server actions one at a time, and those lookups run while typing and in
// parallel.

type PollUpdate = { poll: SerializedCourtPollDetails };
type PollUpdateWithNotification = PollUpdate & { notification: NotificationDispatchSummary | null };

async function withPollAccount<T>(
  fallback: string,
  handler: (ctx: { accountId: string; deps: PollServiceDeps }) => Promise<T>,
): Promise<ActionResult<T>> {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) return { ok: false, error: "Sign in required." };
  return guardAction(
    {
      fallback,
      hideErrorDetails: true,
      onError: (error) => (error instanceof PollError ? { ok: false, error: error.message } : undefined),
    },
    async () => {
      const deps: PollServiceDeps = {
        domainRepo: getActionRepository(),
        pollRepo: getPollRepository(),
        pushTransport: getPushTransport(),
      };
      return { ok: true as const, data: await handler({ accountId, deps }) };
    },
  );
}

export async function createCourtPollAction(input: unknown): Promise<ActionResult<PollUpdateWithNotification>> {
  return withPollAccount("Could not create court poll.", async ({ accountId, deps }) => {
    const result = await createCourtPoll(deps, accountId, input);
    return { poll: serializePollDetails(result.details, accountId), notification: result.notification ?? null };
  });
}

export async function deleteCourtPollAction(pollId: string): Promise<ActionResult<null>> {
  return withPollAccount("Could not delete court poll.", async ({ accountId, deps }) => {
    await deleteCourtPoll(deps, accountId, pollId);
    return null;
  });
}

export async function addCourtPollOptionAction(pollId: string, input: unknown): Promise<ActionResult<PollUpdate>> {
  return withPollAccount("Could not add court option.", async ({ accountId, deps }) => {
    const details = await addCourtPollOption(deps, accountId, pollId, input);
    return { poll: serializePollDetails(details, accountId) };
  });
}

export async function submitCourtPollResponseAction(pollId: string, input: unknown): Promise<ActionResult<PollUpdate>> {
  return withPollAccount("Could not save your vote.", async ({ accountId, deps }) => {
    const details = await submitCourtPollResponse(deps, accountId, pollId, input);
    return { poll: serializePollDetails(details, accountId) };
  });
}

export async function confirmCourtPollAction(
  pollId: string,
  input: unknown,
): Promise<ActionResult<PollUpdateWithNotification>> {
  return withPollAccount("Could not confirm court.", async ({ accountId, deps }) => {
    const result = await confirmCourtPoll(deps, accountId, pollId, input);
    return { poll: serializePollDetails(result.details, accountId), notification: result.notification ?? null };
  });
}

export async function publishCourtPollAction(
  pollId: string,
  input?: { timeZone?: unknown },
): Promise<ActionResult<PollUpdateWithNotification>> {
  return withPollAccount("Could not publish court poll.", async ({ accountId, deps }) => {
    // An invalid time zone is ignored (the poll's own time zone is used), as before.
    const parsedTz = optionalTimeZoneSchema.safeParse(input?.timeZone);
    const timeZone = parsedTz.success ? parsedTz.data : undefined;
    const result = await publishCourtPoll(deps, accountId, pollId, { timeZone });
    return { poll: serializePollDetails(result.details, accountId), notification: result.notification ?? null };
  });
}

export async function suggestCourtPollTimeAction(pollId: string, input: unknown): Promise<ActionResult<PollUpdate>> {
  return withPollAccount("Could not suggest a new time.", async ({ accountId, deps }) => {
    const details = await suggestCourtPollTime(deps, accountId, pollId, input);
    return { poll: serializePollDetails(details, accountId) };
  });
}

export async function deleteCourtPollTimeSuggestionAction(
  pollId: string,
  suggestionId: string,
): Promise<ActionResult<PollUpdate>> {
  return withPollAccount("Could not remove suggested time.", async ({ accountId, deps }) => {
    const details = await deleteCourtPollTimeSuggestion(deps, accountId, pollId, suggestionId);
    return { poll: serializePollDetails(details, accountId) };
  });
}

export async function toggleCourtPollTimeVoteAction(
  pollId: string,
  suggestionId: string,
): Promise<ActionResult<PollUpdate>> {
  return withPollAccount("Could not update time vote.", async ({ accountId, deps }) => {
    const details = await toggleCourtPollTimeVote(deps, accountId, pollId, suggestionId);
    return { poll: serializePollDetails(details, accountId) };
  });
}
