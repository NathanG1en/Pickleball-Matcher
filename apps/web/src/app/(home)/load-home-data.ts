import { defaultDependencies } from "@/app/actions/action-context";
import type { HomeCourtPollSummary } from "@/components/home/home-court-polls";
import type { HomeGroupSummary } from "@/components/home/your-groups-home";
import type { DomainRepository } from "@/lib/domain/repositories";
import { hasAccountVotedInPoll, selectActiveVotablePollsForAccount } from "@/lib/polls/active";
import { getPollRepository } from "@/lib/polls/context";
import { viewOpenPlaySession } from "@/lib/sessions/open-play-auto-close";

/** Groups this viewer belongs to, from the player account and any guest joins, with their live session. */
export async function loadHomeGroups(
  repo: DomainRepository,
  playerAccountId: string | null,
  guestGroups: Readonly<Record<string, string>>,
): Promise<HomeGroupSummary[]> {
  const byId = new Map<string, string>();
  if (playerAccountId) {
    for (const group of await repo.listAccountGroups(playerAccountId))
      byId.set(group.id, group.name);
  }
  await Promise.all(
    Object.entries(guestGroups).map(async ([groupId, playerId]) => {
      if (byId.has(groupId)) return;
      const [group, players] = await Promise.all([
        repo.getGroup(groupId),
        repo.listPlayers(groupId),
      ]);
      if (group && players.some((player) => player.id === playerId && player.active))
        byId.set(group.id, group.name);
    }),
  );

  const now = defaultDependencies.now();
  const groups = await Promise.all(
    [...byId].map(async ([id, name]): Promise<HomeGroupSummary> => {
      let active = (await repo.listSessions(id)).find((session) => session.status === "active");
      if (active?.type === "open_play") {
        // Viewing the home page never writes (#231, #331): check inactivity read-only.
        const syncGames = await repo.listOpenPlaySyncGames(active.id);
        const viewed = viewOpenPlaySession(active, syncGames, now);
        active = viewed.status === "active" ? viewed : undefined;
      }
      return {
        id,
        name,
        liveSession: active
          ? {
            id: active.id,
            roundNumber: active.currentRoundNumber,
            type: active.type === "open_play" ? "open_play" : "regular",
          }
          : null,
      };
    }),
  );
  // Live groups first, then alphabetical.
  return groups.sort(
    (a, b) =>
      Number(Boolean(b.liveSession)) - Number(Boolean(a.liveSession)) ||
      a.name.localeCompare(b.name),
  );
}

/** Active court polls that the signed-in account can currently vote in across all their groups. */
export async function loadHomeCourtPolls(
  groups: readonly { id: string; name: string }[],
  playerAccountId: string,
): Promise<HomeCourtPollSummary[]> {
  if (groups.length === 0) return [];
  const pollRepo = getPollRepository();
  const groupNameById = new Map(groups.map((g) => [g.id, g.name]));
  const perGroup = await Promise.all(
    groups.map(async (g) => {
      try {
        return await pollRepo.listGroupPolls(g.id);
      } catch {
        return [];
      }
    }),
  );
  const active = selectActiveVotablePollsForAccount(perGroup.flat(), playerAccountId);
  return active.map((item): HomeCourtPollSummary => {
    const confirmedOption = item.poll.confirmedOptionId
      ? item.options.find((opt) => opt.id === item.poll.confirmedOptionId)
      : null;
    return {
      pollId: item.poll.id,
      groupId: item.poll.groupId,
      groupName: groupNameById.get(item.poll.groupId) ?? "Group",
      pollType: item.poll.pollType,
      title: item.poll.title,
      status: item.poll.status === "confirmed" ? "confirmed" : "published",
      isVotingOpen: item.isVotingOpen,
      viewerVoted: hasAccountVotedInPoll(item, playerAccountId),
      confirmedCourtName: confirmedOption?.courtName ?? null,
      slotCount: item.options.length,
      playAtIso: item.poll.playAt.toISOString(),
      votingDeadlineIso: item.poll.votingDeadline.toISOString(),
      totalResponded: item.totalResponded,
      audienceCount: item.audience.length,
    };
  });
}
