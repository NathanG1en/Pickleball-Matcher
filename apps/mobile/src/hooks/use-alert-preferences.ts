import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { PollAlertPreferences, PollAlertScope } from "@relly/api-client";
import { useAuth } from "@/lib/auth-context";

/** The same starting point as the server, shown until the saved settings arrive. */
const DEFAULTS: PollAlertPreferences = {
  notifyNewCourtProposals: true,
  notifyPollVotes: false,
  notifyNewTimeProposals: true,
};

/**
 * The poll alert switches for the account, a group or one poll. They read and save the settings the
 * PWA uses (`PollNotificationPreferencesCard`), and go back if a save fails.
 */
export function useAlertPreferences({ groupId, pollId }: PollAlertScope = {}) {
  const { api, account } = useAuth();
  const queryClient = useQueryClient();
  const root = ["alert-preferences", account?.id ?? null];
  const queryKey = [...root, groupId ?? null, pollId ?? null];

  const { data } = useQuery({
    queryKey,
    queryFn: () => api.push.getPreferences({ groupId, pollId }),
    enabled: Boolean(account),
  });
  const save = useMutation({
    mutationFn: (next: PollAlertPreferences | null) =>
      next
        ? api.push.savePreferences(next, { groupId, pollId })
        : api.push.resetPreferences({ groupId, pollId }),
    onSuccess: async (saved) => {
      queryClient.setQueryData(queryKey, saved);
      // A group or poll without its own settings follows the ones just changed.
      await queryClient.invalidateQueries({ queryKey: root });
    },
  });

  const preferences = (save.isPending ? save.variables : null) ?? data?.preferences ?? DEFAULTS;

  return {
    preferences,
    source: data?.source ?? "default",
    hasOverride: data?.hasOverride ?? false,
    /** Saving, or not read yet: a switch flipped now could save over settings it never showed. */
    busy: save.isPending || !data,
    error: save.isError ? "Could not save notification preferences." : null,
    toggle: (key: keyof PollAlertPreferences) => {
      if (data && !save.isPending) save.mutate({ ...preferences, [key]: !preferences[key] });
    },
    reset: () => {
      if (!save.isPending) save.mutate(null);
    },
  };
}
