import { actorOf, can, GroupAccess } from "@/lib/auth/group-access";
import type { GroupRepository, IdentityRepository } from "@/lib/domain/repositories";

/** What polls read from the domain: groups and the roster, plus player accounts (#224). */
type PollDomainRepository = GroupRepository & Pick<IdentityRepository, "getPlayerAccount">;
import {
  buildConfirmNotificationCopy,
  buildPublishNotificationCopy,
  deliverPollActivityNotification,
  deliverPollNotificationEvent,
  formatRelativeNotificationDay,
  formatTimeOnly,
  type PushTransport,
} from "./push";
import { PollError } from "./errors";
import type { CourtPollRepository } from "./repository";
import type { CourtPollDetails, NotificationDispatchSummary, SavedGroupCourt } from "./types";
import {
  addPollOptionInputSchema,
  confirmPollInputSchema,
  createCourtPollInputSchema,
  submitPollResponseInputSchema,
  suggestPollTimeInputSchema,
} from "./validation";

export interface PollServiceDeps {
  readonly domainRepo: PollDomainRepository;
  readonly pollRepo: CourtPollRepository;
  readonly pushTransport: PushTransport;
  readonly now?: () => Date;
}

export async function isGroupPollHost(
  domainRepo: PollDomainRepository,
  groupId: string,
  accountId: string,
): Promise<boolean> {
  const access = new GroupAccess(domainRepo, groupId, actorOf(accountId));
  if (!(await access.group())) return false;
  return (await can(access, "organize")).allowed;
}

export async function isGroupPollMember(
  domainRepo: PollDomainRepository,
  groupId: string,
  accountId: string,
): Promise<boolean> {
  const access = new GroupAccess(domainRepo, groupId, actorOf(accountId));
  if (!(await access.group())) return false;
  return (await can(access, "belong")).allowed;
}

export async function getEligibleGroupAccountIds(
  domainRepo: PollDomainRepository,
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
  if (input.pollType === "vote") {
    if (!canHost) {
      throw new PollError("Only a group host or organizer can create court voting polls.", 403);
    }
  } else {
    const isMember = canHost || (await isGroupPollMember(deps.domainRepo, input.groupId, actorAccountId));
    if (!isMember) {
      throw new PollError("Only group members can create an open signup poll.", 403);
    }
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

  let pollPlayAt: Date;
  let pollDeadline: Date;
  let mappedOptions: {
    courtName: string;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
    mapUrl: string | null;
    playAt: Date | null;
  }[];

  if (input.pollType === "open_signup") {
    const fallbackDate = input.playAt ? new Date(input.playAt) : null;
    const slotDates = input.options.map((opt) => {
      const date = opt.playAt ? new Date(opt.playAt) : fallbackDate;
      if (!date || Number.isNaN(date.getTime())) {
        throw new PollError("Each court slot needs a valid date and time.", 400);
      }
      return date;
    });
    const minMs = Math.min(...slotDates.map((d) => d.getTime()));
    const maxMs = Math.max(...slotDates.map((d) => d.getTime()));
    pollPlayAt = new Date(minMs);
    pollDeadline = new Date(maxMs);
    mappedOptions = input.options.map((opt, idx) => ({
      courtName: opt.courtName,
      address: opt.address,
      latitude: opt.latitude,
      longitude: opt.longitude,
      mapUrl: opt.mapUrl,
      playAt: slotDates[idx]!,
    }));
  } else {
    pollPlayAt = new Date(input.playAt!);
    pollDeadline = new Date(input.votingDeadline!);
    mappedOptions = input.options.map((opt) => ({
      courtName: opt.courtName,
      address: opt.address,
      latitude: opt.latitude,
      longitude: opt.longitude,
      mapUrl: opt.mapUrl,
      playAt: opt.playAt ? new Date(opt.playAt) : null,
    }));
  }

  const created = await deps.pollRepo.createPoll(
    {
      groupId: input.groupId,
      createdByAccountId: actorAccountId,
      pollType: input.pollType,
      title: input.title,
      playAt: pollPlayAt,
      votingDeadline: pollDeadline,
      options: mappedOptions,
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

  // For open signup polls, automatically sign up the creator for the initial slot(s) they posted.
  if (input.pollType === "open_signup" && published.details.isVotingOpen && published.details.options.length > 0) {
    const signedUp = await deps.pollRepo.upsertResponse({
      pollId: published.details.poll.id,
      accountId: actorAccountId,
      cantMakeIt: false,
      selectedOptionIds: published.details.options.map((opt) => opt.id),
      now,
    });
    return { details: signedUp, notification: published.notification };
  }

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
  const canPublishOpenSignup =
    poll.pollType === "open_signup" && poll.createdByAccountId === actorAccountId;
  if (!canHost && !canPublishOpenSignup) {
    throw new PollError("Only a group host or organizer can publish this poll.", 403);
  }
  const [group, senderAccount] = await Promise.all([
    deps.domainRepo.getGroup(poll.groupId),
    deps.domainRepo.getPlayerAccount(actorAccountId),
  ]);
  if (!group) {
    throw new PollError("Group not found.", 404);
  }

  const copy = buildPublishNotificationCopy({
    groupName: group.name,
    senderName: senderAccount?.name ?? null,
    poll,
    timeZone: options?.timeZone,
    now,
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
  if (poll.pollType === "open_signup") {
    throw new PollError("Open signup polls don't require confirming a single venue.", 400);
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
  const access = new GroupAccess(deps.domainRepo, poll.groupId, actorOf(actorAccountId), { group });
  const isGroupOwner = (await can(access, "host")).allowed;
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
  const access = new GroupAccess(deps.domainRepo, details.poll.groupId, actorOf(viewerAccountId), { group });
  const isHost = await isGroupPollHost(deps.domainRepo, details.poll.groupId, viewerAccountId);
  const canDelete =
    details.poll.createdByAccountId === viewerAccountId ||
    (await can(access, "host")).allowed;
  const isCreator = details.poll.createdByAccountId === viewerAccountId;
  const inAudience = details.audience.some((member) => member.accountId === viewerAccountId);
  if (!isHost && !inAudience) {
    throw new PollError("You don't have access to this court poll.", 403);
  }
  if (details.poll.status === "draft" && !isHost && !isCreator) {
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

  const updated = await deps.pollRepo.addPollOption({
    pollId,
    courtName: parsed.data.courtName,
    address: parsed.data.address,
    latitude: parsed.data.latitude,
    longitude: parsed.data.longitude,
    mapUrl: parsed.data.mapUrl,
    playAt: parsed.data.playAt ? new Date(parsed.data.playAt) : null,
    now,
  });

  if (poll.status === "published") {
    const [group, actor] = await Promise.all([
      deps.domainRepo.getGroup(poll.groupId),
      deps.domainRepo.getPlayerAccount(viewerAccountId),
    ]);
    const title = poll.title?.trim() || group?.name || "Court Poll";
    const actorName = actor?.name?.trim() || "Someone";
    await deliverPollActivityNotification({
      repository: deps.pollRepo,
      transport: deps.pushTransport,
      pollId: poll.id,
      groupId: poll.groupId,
      activityType: "new_court_proposal",
      actorAccountId: viewerAccountId,
      title,
      body: `${actorName} proposed ${parsed.data.courtName}.`,
    });
  }

  return updated;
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
  const updated = await deps.pollRepo.upsertResponse({
    pollId,
    accountId: viewerAccountId,
    cantMakeIt: parsed.data.cantMakeIt,
    selectedOptionIds: parsed.data.selectedOptionIds,
    now,
  });

  if (updated.poll.status === "published") {
    const [group, actor] = await Promise.all([
      deps.domainRepo.getGroup(updated.poll.groupId),
      deps.domainRepo.getPlayerAccount(viewerAccountId),
    ]);
    const title = updated.poll.title?.trim() || group?.name || "Court Poll";
    const actorName = actor?.name?.trim() || "Someone";
    const body = parsed.data.cantMakeIt
      ? `${actorName} can't make it.`
      : updated.poll.pollType === "open_signup"
        ? `${actorName} signed up on the poll.`
        : `${actorName} voted on the poll.`;
    await deliverPollActivityNotification({
      repository: deps.pollRepo,
      transport: deps.pushTransport,
      pollId: updated.poll.id,
      groupId: updated.poll.groupId,
      activityType: "poll_vote",
      actorAccountId: viewerAccountId,
      title,
      body,
    });
  }

  return updated;
}

export async function suggestCourtPollTime(
  deps: PollServiceDeps,
  viewerAccountId: string,
  pollId: string,
  rawInput: unknown,
): Promise<CourtPollDetails> {
  const parsed = suggestPollTimeInputSchema.safeParse(rawInput);
  if (!parsed.success) {
    throw new PollError(parsed.error.issues[0]?.message ?? "Invalid suggested time.", 400);
  }
  const proposedPlayAt = new Date(parsed.data.playAt);
  if (Number.isNaN(proposedPlayAt.getTime())) {
    throw new PollError("Enter a valid date and time.", 400);
  }

  const now = deps.now ? deps.now() : new Date();
  const poll = await deps.pollRepo.getPoll(pollId);
  if (!poll) {
    throw new PollError("Poll not found.", 404);
  }
  const isHost = await isGroupPollHost(deps.domainRepo, poll.groupId, viewerAccountId);
  const inAudience = await deps.pollRepo.isAccountInAudience(pollId, viewerAccountId);
  if (!isHost && !inAudience) {
    throw new PollError("Only eligible players or group hosts can suggest a new time.", 403);
  }

  const updated = await deps.pollRepo.addTimeSuggestion({
    pollId,
    proposedPlayAt,
    suggestedByAccountId: viewerAccountId,
    now,
  });

  if (poll.status === "published") {
    const [group, actor] = await Promise.all([
      deps.domainRepo.getGroup(poll.groupId),
      deps.domainRepo.getPlayerAccount(viewerAccountId),
    ]);
    const title = poll.title?.trim() || group?.name || "Court Poll";
    const actorName = actor?.name?.trim() || "Someone";
    const timeLabel = formatTimeOnly(proposedPlayAt, parsed.data.timeZone);
    const relativeDay = formatRelativeNotificationDay(proposedPlayAt, now, parsed.data.timeZone);
    await deliverPollActivityNotification({
      repository: deps.pollRepo,
      transport: deps.pushTransport,
      pollId: poll.id,
      groupId: poll.groupId,
      activityType: "new_time_proposal",
      actorAccountId: viewerAccountId,
      title,
      body: `${actorName} proposed a new time: ${timeLabel} ${relativeDay}.`,
    });
  }

  return updated;
}

export async function toggleCourtPollTimeVote(
  deps: PollServiceDeps,
  viewerAccountId: string,
  pollId: string,
  suggestionId: string,
): Promise<CourtPollDetails> {
  const now = deps.now ? deps.now() : new Date();
  const poll = await deps.pollRepo.getPoll(pollId);
  if (!poll) {
    throw new PollError("Poll not found.", 404);
  }
  const isHost = await isGroupPollHost(deps.domainRepo, poll.groupId, viewerAccountId);
  const inAudience = await deps.pollRepo.isAccountInAudience(pollId, viewerAccountId);
  if (!isHost && !inAudience) {
    throw new PollError("Only eligible players or group hosts can vote on suggested times.", 403);
  }

  return deps.pollRepo.toggleTimeSuggestionVote({
    pollId,
    suggestionId,
    accountId: viewerAccountId,
    now,
  });
}

export async function deleteCourtPollTimeSuggestion(
  deps: PollServiceDeps,
  viewerAccountId: string,
  pollId: string,
  suggestionId: string,
): Promise<CourtPollDetails> {
  const now = deps.now ? deps.now() : new Date();
  const poll = await deps.pollRepo.getPoll(pollId);
  if (!poll) {
    throw new PollError("Poll not found.", 404);
  }
  return deps.pollRepo.deleteTimeSuggestion({
    pollId,
    suggestionId,
    actorAccountId: viewerAccountId,
    now,
  });
}
