import { apiOk, requireApiGroupAction, requireApiPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { can } from "@/lib/auth/group-access";
import { getEligibleGroupAccountIds } from "@/lib/polls/service";
import { pollDeps } from "../_context";

/** What the new poll form starts from: who can be invited, the last poll and the group's courts. */
export async function GET(request: Request, context: { params: Promise<{ groupId: string }> }) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const accountId = await requireApiPlayer(request);
    const { access } = await requireApiGroupAction(request, groupId, "belong");
    const { domainRepo, pollRepo } = pollDeps();
    const [eligible, polls, savedCourts, canHost] = await Promise.all([
      getEligibleGroupAccountIds(domainRepo, groupId),
      pollRepo.listGroupPolls(groupId),
      pollRepo.listSavedGroupCourts(groupId),
      can(access, "organize"),
    ]);
    const latest = polls[0];
    return apiOk({
      groupName: eligible.groupName,
      viewerAccountId: accountId,
      canCreateVote: canHost.allowed,
      members: eligible.members,
      savedCourts,
      lastPoll: latest
        ? {
            title: latest.poll.title,
            playAtIso: latest.poll.playAt.toISOString(),
            votingDeadlineIso: latest.poll.votingDeadline.toISOString(),
            options: latest.options.map(({ courtName, address, latitude, longitude, mapUrl }) => ({
              courtName,
              address,
              latitude,
              longitude,
              mapUrl,
            })),
          }
        : null,
    });
  });
}
