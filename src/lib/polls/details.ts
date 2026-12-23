/** Pure poll read models: who voted for what, and the shape sent to the browser. */
import {
  type CourtPollAudienceMember,
  type CourtPollDetails,
  type CourtPollOptionRecord,
  type CourtPollOptionSummary,
  type CourtPollRecord,
  type CourtPollResponseRecord,
  type CourtPollTimeSuggestionSummary,
  type CourtPollVoter,
  type SerializedCourtPollDetails,
} from "./types";

export function isPollVotingOpen(poll: Pick<CourtPollRecord, "status" | "votingDeadline">, now: Date): boolean {
  return poll.status === "published" && now.getTime() < poll.votingDeadline.getTime();
}

export function buildPollDetails(
  poll: CourtPollRecord,
  rawOptions: readonly CourtPollOptionRecord[],
  audience: readonly CourtPollAudienceMember[],
  responses: readonly CourtPollResponseRecord[],
  now: Date,
  timeSuggestions: readonly CourtPollTimeSuggestionSummary[] = [],
): CourtPollDetails {
  const audienceMap = new Map<string, CourtPollAudienceMember>();
  for (const member of audience) {
    audienceMap.set(member.accountId, member);
  }

  const votesByOption = new Map<string, CourtPollVoter[]>();
  const cantMakeItVoters: CourtPollVoter[] = [];

  for (const response of responses) {
    const audienceMember = audienceMap.get(response.accountId);
    const voter: CourtPollVoter = {
      accountId: response.accountId,
      name: response.playerName ?? audienceMember?.name ?? response.accountId,
      avatarColor: response.playerAvatarColor ?? audienceMember?.avatarColor ?? null,
      avatarIcon: response.playerAvatarIcon ?? audienceMember?.avatarIcon ?? null,
    };
    if (response.cantMakeIt) {
      cantMakeItVoters.push(voter);
      continue;
    }
    for (const optionId of response.selectedOptionIds) {
      const list = votesByOption.get(optionId) ?? [];
      list.push(voter);
      votesByOption.set(optionId, list);
    }
  }

  const options: CourtPollOptionSummary[] = [...rawOptions]
    .sort((a, b) => a.sortOrder - b.sortOrder || a.id.localeCompare(b.id))
    .map((option) => {
      const voters = votesByOption.get(option.id) ?? [];
      return {
        ...option,
        voteCount: voters.length,
        voterNames: voters.map((v) => v.name),
        voters,
      };
    });

  return {
    poll,
    options,
    timeSuggestions,
    audience,
    responses,
    cantMakeItCount: cantMakeItVoters.length,
    cantMakeItNames: cantMakeItVoters.map((v) => v.name),
    cantMakeItVoters,
    totalResponded: responses.length,
    isVotingOpen: isPollVotingOpen(poll, now),
  };
}

export function serializePollDetails(
  details: CourtPollDetails,
  viewerAccountId: string | null,
): SerializedCourtPollDetails {
  const myResponseRecord = viewerAccountId
    ? details.responses.find((r) => r.accountId === viewerAccountId) ?? null
    : null;

  return {
    poll: {
      id: details.poll.id,
      groupId: details.poll.groupId,
      createdByAccountId: details.poll.createdByAccountId,
      pollType: details.poll.pollType,
      title: details.poll.title,
      playAt: details.poll.playAt.toISOString(),
      votingDeadline: details.poll.votingDeadline.toISOString(),
      status: details.poll.status,
      publishedAt: details.poll.publishedAt?.toISOString() ?? null,
      confirmedOptionId: details.poll.confirmedOptionId,
      confirmedAt: details.poll.confirmedAt?.toISOString() ?? null,
      confirmedByAccountId: details.poll.confirmedByAccountId,
      createdAt: details.poll.createdAt.toISOString(),
      updatedAt: details.poll.updatedAt.toISOString(),
    },
    options: details.options.map((opt) => ({
      id: opt.id,
      pollId: opt.pollId,
      courtName: opt.courtName,
      address: opt.address,
      latitude: opt.latitude,
      longitude: opt.longitude,
      mapUrl: opt.mapUrl,
      playAt: opt.playAt?.toISOString() ?? null,
      sortOrder: opt.sortOrder,
      voteCount: opt.voteCount,
      voterNames: [...opt.voterNames],
      voters: opt.voters.map((v) => ({ ...v })),
    })),
    timeSuggestions: details.timeSuggestions.map((ts) => ({
      id: ts.id,
      pollId: ts.pollId,
      proposedPlayAt: ts.proposedPlayAt.toISOString(),
      suggestedByAccountId: ts.suggestedByAccountId,
      suggestedByName: ts.suggestedByName,
      voteCount: ts.voteCount,
      voterNames: [...ts.voterNames],
      votedByMe: Boolean(viewerAccountId && ts.voterAccountIds.includes(viewerAccountId)),
      suggestedByMe: Boolean(viewerAccountId && ts.suggestedByAccountId === viewerAccountId),
    })),
    audienceCount: details.audience.length,
    cantMakeItCount: details.cantMakeItCount,
    cantMakeItNames: [...details.cantMakeItNames],
    cantMakeItVoters: details.cantMakeItVoters.map((v) => ({ ...v })),
    totalResponded: details.totalResponded,
    isVotingOpen: details.isVotingOpen,
    myResponse: myResponseRecord
      ? {
          cantMakeIt: myResponseRecord.cantMakeIt,
          selectedOptionIds: [...myResponseRecord.selectedOptionIds],
          updatedAt: myResponseRecord.updatedAt.toISOString(),
        }
      : null,
  };
}
