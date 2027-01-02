import { serializePollDetails } from "@/lib/polls/details";
import type { CourtPollDetails } from "@/lib/polls/types";

export function flattenPollDetail(
  details: CourtPollDetails,
  viewerAccountId: string | null,
  extras?: { readonly canConfirm?: boolean; readonly canDelete?: boolean },
) {
  const s = serializePollDetails(details, viewerAccountId);
  return {
    id: s.poll.id,
    groupId: s.poll.groupId,
    pollType: s.poll.pollType,
    title: s.poll.title,
    status: s.poll.status,
    playAt: s.poll.playAt,
    votingDeadline: s.poll.votingDeadline,
    confirmedOptionId: s.poll.confirmedOptionId,
    createdAt: s.poll.createdAt,
    votingOpen: s.isVotingOpen,
    totalResponded: s.totalResponded,
    audienceCount: s.audienceCount,
    viewerOptionIds: s.myResponse?.selectedOptionIds ?? [],
    viewerHasResponded: s.myResponse !== null,
    viewerCantMakeIt: s.myResponse?.cantMakeIt ?? false,
    cantMakeItCount: s.cantMakeItCount,
    cantMakeItVoters: s.cantMakeItVoters,
    options: s.options,
    timeSuggestions: s.timeSuggestions,
    ...(extras?.canConfirm !== undefined ? { canConfirm: extras.canConfirm } : {}),
    ...(extras?.canDelete !== undefined ? { canDelete: extras.canDelete } : {}),
  };
}
