import React from "react";
import { notFound, redirect } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { BackButton } from "@/components/ui/back-button";
import { MobileScrollHeader, MobileScrollStatusPill } from "@/components/ui/mobile-scroll-header";
import { formatPollScrollStatus } from "@/lib/ui/mobile-scroll-header";
import { CourtPollClient } from "@/components/polls/court-poll-client";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import { serializePollDetails } from "@/lib/polls/details";
import { PollError } from "@/lib/polls/errors";
import { getCourtPollForViewer } from "@/lib/polls/service";
import type { CourtPollVoter } from "@/lib/polls/types";

export default async function CourtPollPage({
  params,
}: {
  params: Promise<{ groupId: string; pollId: string }>;
}) {
  const { groupId, pollId } = await params;
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    redirect(`/player-login?next=${encodeURIComponent(`/g/${groupId}/polls/${pollId}`)}`);
  }

  const domainRepo = getActionRepository();
  const pollRepo = getPollRepository();
  const group = await domainRepo.getGroup(groupId);
  if (!group) {
    notFound();
  }

  let details;
  let isHost = false;
  let canDelete = false;
  let accessDeniedMessage: string | null = null;

  try {
    const result = await getCourtPollForViewer(
      {
        domainRepo,
        pollRepo,
        pushTransport: getPushTransport(),
      },
      accountId,
      pollId,
    );
    if (result.details.poll.groupId !== groupId) {
      notFound();
    }
    details = result.details;
    isHost = result.isHost;
    canDelete = result.canDelete;
  } catch (error) {
    if (error instanceof PollError) {
      if (error.httpStatus === 404) {
        notFound();
      }
      if (error.httpStatus === 403) {
        accessDeniedMessage = error.message;
      } else {
        throw error;
      }
    } else {
      throw error;
    }
  }

  if (accessDeniedMessage || !details) {
    return (
      <main className="min-h-dvh p-4 sm:p-6 max-w-xl mx-auto space-y-5 pb-24 text-black w-full">
        <div className="flex items-center justify-between">
          <BackButton
            href={`/g/${groupId}`}
            label="Group"
            ariaLabel="Back to group"
          />
        </div>
        <h1 className="font-display text-2xl font-black uppercase text-black">{group.name}</h1>
        <section
          data-testid="poll-access-denied"
          className="rounded-2xl border-[3px] border-black bg-surface p-6 space-y-2"
        >
          <h2 className="font-display text-xl font-black uppercase text-black">Poll unavailable</h2>
          <p className="text-sm font-bold text-neutral-700">
            {accessDeniedMessage ?? "You are not in the eligible audience for this poll."}
          </p>
        </section>
      </main>
    );
  }

  const audienceViewer = details.audience.find((member) => member.accountId === accountId);
  const [subscriptions, savedCourts, fallbackViewerAccount] = await Promise.all([
    pollRepo.listPushSubscriptionsForAccount(accountId),
    pollRepo.listSavedGroupCourts(groupId),
    audienceViewer ? Promise.resolve(null) : domainRepo.getPlayerAccount(accountId),
  ]);
  const inAudience = Boolean(audienceViewer);
  const currentVoter: CourtPollVoter = {
    accountId,
    name: audienceViewer?.name ?? fallbackViewerAccount?.name ?? "You",
    avatarColor: audienceViewer?.avatarColor ?? fallbackViewerAccount?.avatarColor ?? null,
    avatarIcon: audienceViewer?.avatarIcon ?? fallbackViewerAccount?.avatarIcon ?? null,
  };

  const pollStatus = formatPollScrollStatus({
    status: details.poll.status,
    isVotingOpen: details.isVotingOpen,
  });

  return (
    <main className="min-h-dvh p-4 sm:p-6 max-w-2xl mx-auto space-y-5 pb-24 text-black w-full">
      <MobileScrollHeader
        backHref={`/g/${groupId}?tab=polls`}
        backLabel="Back to group"
        title={details.poll.title}
        rightSlot={
          <MobileScrollStatusPill label={pollStatus.label} tone={pollStatus.tone} />
        }
      >
        <div className="flex items-center justify-between">
          <BackButton
            href={`/g/${groupId}?tab=polls`}
            label="Group"
            ariaLabel="Back to group"
          />
        </div>
      </MobileScrollHeader>

      <CourtPollClient
        initialPoll={serializePollDetails(details, accountId)}
        groupName={group.name}
        isHost={isHost}
        canDelete={canDelete}
        inAudience={inAudience}
        initialPushEnabled={subscriptions.length > 0}
        savedCourts={savedCourts}
        currentAccountId={accountId}
        currentVoter={currentVoter}
      />
    </main>
  );
}
