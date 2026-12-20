import React from "react";
import { notFound, redirect } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { BackButton } from "@/components/ui/back-button";
import { CourtPollClient } from "@/components/polls/court-poll-client";
import { getPollRepository, getPushTransport } from "@/lib/polls/context";
import { PollError, serializePollDetails } from "@/lib/polls/repository";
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
      if (error.status === 404) {
        notFound();
      }
      if (error.status === 403) {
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
      <main className="min-h-screen p-4 sm:p-6 max-w-xl mx-auto space-y-5 pb-24 text-black w-full">
        <div className="flex items-center gap-3">
          <BackButton
            variant="icon"
            href={`/g/${groupId}`}
            ariaLabel="Back to group"
          />
          <h1 className="font-display text-2xl font-black uppercase text-black">{group.name}</h1>
        </div>
        <section
          data-testid="poll-access-denied"
          className="rounded-2xl border-[3px] border-black bg-[#FFFDF7] p-6 space-y-2"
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

  return (
    <main className="min-h-screen p-4 sm:p-6 max-w-2xl mx-auto space-y-5 pb-24 text-black w-full">
      <div className="flex items-center gap-3">
        <BackButton
          variant="icon"
          href={`/g/${groupId}?tab=polls`}
          ariaLabel="Back to group"
        />
        <p className="text-sm font-black uppercase text-neutral-700">{group.name}</p>
      </div>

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
