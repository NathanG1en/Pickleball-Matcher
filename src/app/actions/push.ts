"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { getActivePlayerAccountId } from "@/app/actions/action-context";
import { canAccessNotificationScope } from "@/app/actions/push-access";
import { runAction, type ActionResult } from "@/app/actions/action-result";
import { getPollRepository } from "@/lib/polls/context";
import type { ScopedPollNotificationPreferences } from "@/lib/polls/types";
import {
  deletePushSubscriptionInputSchema,
  pollNotificationPreferencesSchema,
  pushSubscriptionInputSchema,
} from "@/lib/polls/validation";

// Push alert writes (#235): saving and resetting notification preferences, and turning alerts
// on or off for a device. They replace the PUT/POST/DELETE handlers of /api/push/preferences
// and /api/push/subscriptions, whose GET handlers stay: the browser reads them when a page opens.
// Each answers as before: "Sign in required.", the first validation message, or the fallback
// the client already showed when the route failed.

const SIGN_IN_REQUIRED = { ok: false, error: "Sign in required." } as const;

function errorOptions(fallback: string) {
  return { fallback, hideErrorDetails: true as const, invalid: { firstIssue: fallback } };
}

export async function saveNotificationPreferencesAction(
  input: unknown,
): Promise<ActionResult<ScopedPollNotificationPreferences>> {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) return SIGN_IN_REQUIRED;
  return runAction(
    input,
    { schema: pollNotificationPreferencesSchema, ...errorOptions("Could not save notification preferences.") },
    async (data) => {
      if (!(await canAccessNotificationScope(accountId, { groupId: data.groupId, pollId: data.pollId }))) {
        return { ok: false as const, error: "You don't have access to those notification settings." };
      }
      return {
        ok: true as const,
        data: await getPollRepository().upsertScopedNotificationPreferences(
          accountId,
          {
            notifyNewCourtProposals: data.notifyNewCourtProposals,
            notifyPollVotes: data.notifyPollVotes,
            notifyNewTimeProposals: data.notifyNewTimeProposals,
          },
          { groupId: data.groupId, pollId: data.pollId },
        ),
      };
    },
  );
}

const scopeSchema = z.object({
  groupId: z.string().trim().optional().transform((v) => v || undefined),
  pollId: z.string().trim().optional().transform((v) => v || undefined),
});

export async function resetNotificationOverrideAction(
  input: unknown,
): Promise<ActionResult<ScopedPollNotificationPreferences>> {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) return SIGN_IN_REQUIRED;
  return runAction(
    input,
    { schema: scopeSchema, ...errorOptions("Could not reset notification override.") },
    async ({ groupId, pollId }) => {
      if (!groupId && !pollId) return { ok: false as const, error: "Specify groupId or pollId to reset an override." };
      if (!(await canAccessNotificationScope(accountId, { groupId, pollId }))) {
        return { ok: false as const, error: "You don't have access to those notification settings." };
      }
      return {
        ok: true as const,
        data: await getPollRepository().deleteScopedNotificationPreferences(accountId, { groupId, pollId }),
      };
    },
  );
}

export async function savePushSubscriptionAction(
  input: unknown,
): Promise<ActionResult<{ subscriptionId: string; endpoint: string }>> {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) return SIGN_IN_REQUIRED;
  return runAction(
    input,
    { schema: pushSubscriptionInputSchema, ...errorOptions("Could not save alert settings.") },
    async (data) => {
      const userAgent = (await headers()).get("user-agent")?.slice(0, 300) ?? null;
      const saved = await getPollRepository().upsertPushSubscription({
        accountId,
        endpoint: data.endpoint,
        p256dh: data.keys.p256dh,
        auth: data.keys.auth,
        userAgent,
        deviceLabel: data.deviceLabel ?? null,
      });
      return { ok: true as const, data: { subscriptionId: saved.id, endpoint: saved.endpoint } };
    },
  );
}

/** Turns alerts off for one device (by endpoint), or for every device when no endpoint is given. */
export async function deletePushSubscriptionAction(
  input: unknown,
): Promise<ActionResult<{ deletedCount: number }>> {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) return SIGN_IN_REQUIRED;
  return runAction(
    input ?? {},
    { schema: deletePushSubscriptionInputSchema, ...errorOptions("Could not turn off court alerts.") },
    async (data) => ({
      ok: true as const,
      data: { deletedCount: await getPollRepository().deletePushSubscription(accountId, data.endpoint) },
    }),
  );
}
