import { apiOk, withApiV1 } from "@/app/api/v1/_lib/http";
import { deleteCourtPoll, getCourtPollForViewer } from "@/lib/polls/service";
import { requireGroupPoll, type PollRouteContext } from "../_context";
import { flattenPollDetail } from "../_flatten";

export async function GET(request: Request, context: PollRouteContext) {
  return withApiV1(async () => {
    const { accountId, deps, groupId, pollId } = await requireGroupPoll(request, context);
    const { details, isHost, canDelete } = await getCourtPollForViewer(deps, accountId, pollId);
    const member = details.audience.find((m) => m.accountId === accountId);
    const [group, savedCourts, account] = await Promise.all([
      deps.domainRepo.getGroup(groupId),
      deps.pollRepo.listSavedGroupCourts(groupId),
      member ? null : deps.domainRepo.getPlayerAccount(accountId),
    ]);
    const viewer = member ?? account;
    return apiOk({
      poll: flattenPollDetail(details, accountId, { canConfirm: isHost, canDelete }),
      groupName: group?.name ?? "",
      inAudience: Boolean(member),
      savedCourts,
      viewer: {
        accountId,
        name: viewer?.name ?? "You",
        avatarColor: viewer?.avatarColor ?? null,
        avatarIcon: viewer?.avatarIcon ?? null,
      },
    });
  });
}

export async function DELETE(request: Request, context: PollRouteContext) {
  return withApiV1(async () => {
    const { accountId, deps, pollId } = await requireGroupPoll(request, context);
    await deleteCourtPoll(deps, accountId, pollId);
    return apiOk({ deleted: true as const });
  });
}
