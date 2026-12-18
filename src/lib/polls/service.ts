import type { DomainRepository } from "@/lib/domain/repositories";
import {
  buildConfirmNotificationCopy,
  buildPublishNotificationCopy,
  deliverPollNotificationEvent,
  type PushTransport,
} from "./push";
import { PollError, type CourtPollRepository } from "./repository";
import type { CourtPollDetails, NotificationDispatchSummary, SavedGroupCourt } from "./types";
import {
  addPollOptionInputSchema,
  confirmPollInputSchema,
  createCourtPollInputSchema,
  submitPollResponseInputSchema,
} from "./validation";

export interface PollServiceDeps {
  readonly domainRepo: DomainRepository;
  readonly pollRepo: CourtPollRepository;
  readonly pushTransport: PushTransport;
  readonly now?: () => Date;
}

export async function isGroupPollHost(
  domainRepo: DomainRepository,
  groupId: string,
  accountId: string,
): Promise<boolean> {
  const group = await domainRepo.getGroup(groupId);
  if (!group) return false;
  if (group.ownerAccountId === accountId) return true;
  return domainRepo.isGroupOrganizer(groupId, accountId);
}

export async function getEligibleGroupAccountIds(
  domainRepo: DomainRepository,
  groupId: string,
): Promise<{
  readonly groupName: string;
  readonly ownerAccountId: string | null;
  readonly members: readonly { accountId: string; name: string; username: string | null }[];
}> {
  const group = await domainRepo.getGroup(groupId);
  if (!group) {
    throw new PollError("Group not found.", 404);
  }
  const players = await domainRepo.listPlayers(groupId);
  const byAccount = new Map<string, { accountId: string; name: string; username: string | null }>();
  for (const player of players) {
    if (player.active && player.accountId) {
      byAccount.set(player.accountId, {
        accountId: player.accountId,
        name: player.name,
        username: player.username ?? null,
      });
    }
  }
  if (group.ownerAccountId && !byAccount.has(group.ownerAccountId)) {
    const owner = await domainRepo.getPlayerAccount(group.ownerAccountId);
    if (owner) {
      byAccount.set(owner.id, {
        accountId: owner.id,
        name: owner.name,
        username: owner.username,
      });
    }
  }
  return {
    groupName: group.name,
    ownerAccountId: group.ownerAccountId ?? null,
    members: Array.from(byAccount.values()),
  };
}

export async function createCourtPoll(
  deps: PollServiceDeps,
  actorAccountId: string,
  rawInput: unknown,
): Promise<{ details: CourtPollDetails; notification: NotificationDispatchSummary | null }> {
  const parsed = createCourtPollInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PollError(parsed.error.issues[0]?.message ?? "Invalid poll details.", 400);
  }
  const input = parsed.data;
  const now = deps.now ? deps.now() : new Date();

  const canHost = await isGroupPollHost(deps.domainRepo, input.groupId, actorAccountId);
  if (!canHost) {
    throw new PollError("Only a group host or organizer can create court polls.", 403);
  }

  const eligible = await getEligibleGroupAccountIds(deps.domainRepo, input.groupId);
  const allowedAccountIds = new Set(eligible.members.map((m) => m.accountId));
  allowedAccountIds.add(actorAccountId);

  let audienceAccountIds: string[];
  if (input.audienceAccountIds && input.audienceAccountIds.length > 0) {
    const invalid = input.audienceAccountIds.filter((id) => !allowedAccountIds.has(id));
    if (invalid.length > 0) {
      throw new PollError("Selected audience includes accounts outside this group.", 400);
    }
    audienceAccountIds = Array.from(new Set([...input.audienceAccountIds, actorAccountId]));
  } else {
    audienceAccountIds = Array.from(allowedAccountIds);
  }

  const created = await deps.pollRepo.createPoll(
    {
      groupId: input.groupId,
      createdByAccountId: actorAccountId,
      title: input.title,
      playAt: new Date(input.playAt),
      votingDeadline: new Date(input.votingDeadline),
      options: input.options,
      audienceAccountIds,
    },
    now,
  );

  if (!input.publishImmediately) {
    return { details: created, notification: null };
  }

  const published = await publishCourtPoll(deps, actorAccountId, created.poll.id, {
    timeZone: input.timeZone,
  });
  return published;
}

export async function publishCourtPoll(
  deps: PollServiceDeps,
  actorAccountId: string,
  pollId: string,
  options?: { timeZone?: string },
): Promise<{ details: CourtPollDetails; notification: NotificationDispatchSummary }> {
  const now = deps.now ? deps.now() : new Date();
  const poll = await deps.pollRepo.getPoll(pollId);
  if (!poll) {
    throw new PollError("Poll not found.", 404);
  }
  const canHost = await isGroupPollHost(deps.domainRepo, poll.groupId, actorAccountId);
  if (!canHost) {
    throw new PollError("Only a group host or organizer can publish this poll.", 403);
  }
  const group = await deps.domainRepo.getGroup(poll.groupId);
  if (!group) {
    throw new PollError("Group not found.", 404);
  }

  const copy = buildPublishNotificationCopy({
    groupName: group.name,
    poll,
    timeZone: options?.timeZone,
  });

  // Commit poll transition + durable notification event BEFORE delivering push alerts.
  const publishResult = await deps.pollRepo.publishPollAndEnsureEvent({
    pollId,
    actorAccountId,
    title: copy.title,
    body: copy.body,
    url: copy.url,
    now,
  });

  // Push delivery failures never roll back the committed poll state.
  const notification = await deliverPollNotificationEvent({
    repository: deps.pollRepo,
    event: publishResult.event,
    reusedExistingEvent: publishResult.reusedExistingEvent,
    transport: deps.pushTransport,
    now,
  });

  const details = await deps.pollRepo.getPollDetails(pollId, now);
  if (!details) {
    throw new PollError("Poll not found.", 404);
  }
  return { details, notification };
}

export async function confirmCourtPoll(
  deps: PollServiceDeps,
  actorAccountId: string,
  pollId: string,
  rawInput: unknown,
): Promise<{ details: CourtPollDetails; notification: NotificationDispatchSummary | null }> {
  const parsed = confirmPollInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PollError(parsed.error.issues[0]?.message ?? "Invalid confirmation request.", 400);
  }
  const input = parsed.data;
  const now = deps.now ? deps.now() : new Date();

  const poll = await deps.pollRepo.getPoll(pollId);
  if (!poll) {
    throw new PollError("Poll not found.", 404);
  }
  const canHost = await isGroupPollHost(deps.domainRepo, poll.groupId, actorAccountId);
  if (!canHost) {
    throw new PollError("Only a group host or organizer can confirm a court.", 403);
  }
  const group = await deps.domainRepo.getGroup(poll.groupId);
  if (!group) {
    throw new PollError("Group not found.", 404);
  }

  // Commit confirmation + durable notification event BEFORE delivering push alerts.
  const confirmResult = await deps.pollRepo.confirmPollAndEnsureEvent({
    pollId,
    confirmedOptionId: input.confirmedOptionId,
    actorAccountId,
    notify: input.notify,
    playAt: input.playAt ? new Date(input.playAt) : undefined,
    buildNotification: (option, updatedPoll) =>
      buildConfirmNotificationCopy({
        groupName: group.name,
        poll: updatedPoll,
        option,
        timeZone: input.timeZone,
      }),
    now,
  });

  let notification: NotificationDispatchSummary | null = null;
  if (confirmResult.event) {
    notification = await deliverPollNotificationEvent({
      repository: deps.pollRepo,
      event: confirmResult.event,
      reusedExistingEvent: confirmResult.reusedExistingEvent,
      transport: deps.pushTransport,
      now,
    });
  }

  const details = await deps.pollRepo.getPollDetails(pollId, now);
  if (!details) {
    throw new PollError("Poll not found.", 404);
  }
  return { details, notification };
}

export async function deleteCourtPoll(
  deps: PollServiceDeps,
  actorAccountId: string,
  pollId: string,
): Promise<void> {
  const poll = await deps.pollRepo.getPoll(pollId);
  if (!poll) {
    throw new PollError("Poll not found.", 404);
  }
  const group = await deps.domainRepo.getGroup(poll.groupId);
  if (!group) {
    throw new PollError("Group not found.", 404);
  }
  const isCreator = poll.createdByAccountId === actorAccountId;
  const isGroupOwner = group.ownerAccountId === actorAccountId;
  if (!isCreator && !isGroupOwner) {
    throw new PollError("Only the poll creator or group owner can delete this poll.", 403);
  }

  const deleted = await deps.pollRepo.deletePoll(pollId);
  if (!deleted) {
    throw new PollError("Poll not found.", 404);
  }
}

export async function getCourtPollForViewer(
  deps: PollServiceDeps,
  viewerAccountId: string,
  pollId: string,
): Promise<{ details: CourtPollDetails; isHost: boolean; canDelete: boolean }> {
  const now = deps.now ? deps.now() : new Date();
  const details = await deps.pollRepo.getPollDetails(pollId, now);
  if (!details) {
    throw new PollError("Poll not found.", 404);
  }

  const group = await deps.domainRepo.getGroup(details.poll.groupId);
  const isHost = await isGroupPollHost(deps.domainRepo, details.poll.groupId, viewerAccountId);
  const canDelete =
    details.poll.createdByAccountId === viewerAccountId ||
    group?.ownerAccountId === viewerAccountId;
  const inAudience = details.audience.some((member) => member.accountId === viewerAccountId);
  if (!isHost && !inAudience) {
    throw new PollError("You don't have access to this court poll.", 403);
  }
  if (details.poll.status === "draft" && !isHost) {
    throw new PollError("This poll hasn't been published yet.", 403);
  }

  return { details, isHost, canDelete };
}

export async function addCourtPollOption(
  deps: PollServiceDeps,
  viewerAccountId: string,
  pollId: string,
  rawInput: unknown,
): Promise<CourtPollDetails> {
  const parsed = addPollOptionInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PollError(parsed.error.issues[0]?.message ?? "Invalid court option.", 400);
  }
  const now = deps.now ? deps.now() : new Date();
  const poll = await deps.pollRepo.getPoll(pollId);
  if (!poll) {
    throw new PollError("Poll not found.", 404);
  }

  const isHost = await isGroupPollHost(deps.domainRepo, poll.groupId, viewerAccountId);
  const inAudience = await deps.pollRepo.isAccountInAudience(pollId, viewerAccountId);
  if (!isHost && !inAudience) {
    throw new PollError("Only eligible players or group hosts can suggest courts.", 403);
  }
  if (poll.status === "draft" && !isHost) {
    throw new PollError("This poll hasn't been published yet.", 403);
  }

  return deps.pollRepo.addPollOption({
    pollId,
    courtName: parsed.data.courtName,
    mapUrl: parsed.data.mapUrl,
    now,
  });
}

export async function listGroupSavedCourts(
  deps: Pick<PollServiceDeps, "pollRepo">,
  groupId: string,
): Promise<readonly SavedGroupCourt[]> {
  return deps.pollRepo.listSavedGroupCourts(groupId);
}

export async function submitCourtPollResponse(
  deps: PollServiceDeps,
  viewerAccountId: string,
  pollId: string,
  rawInput: unknown,
): Promise<CourtPollDetails> {
  const parsed = submitPollResponseInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PollError(parsed.error.issues[0]?.message ?? "Invalid vote.", 400);
  }
  const now = deps.now ? deps.now() : new Date();
  return deps.pollRepo.upsertResponse({
    pollId,
    accountId: viewerAccountId,
    cantMakeIt: parsed.data.cantMakeIt,
    selectedOptionIds: parsed.data.selectedOptionIds,
    now,
  });
}
