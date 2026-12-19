import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { ChevronLeftIcon } from "@/components/ui/icons";
import { CreatePollForm } from "@/components/polls/create-poll-form";
import { getPollRepository } from "@/lib/polls/context";
import { getEligibleGroupAccountIds, isGroupPollHost, isGroupPollMember } from "@/lib/polls/service";

export default async function NewCourtPollPage({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string }>;
  searchParams?: Promise<{ type?: string }>;
}) {
  const [{ groupId }, resolvedSearchParams] = await Promise.all([
    params,
    searchParams ?? Promise.resolve<{ type?: string }>({}),
  ]);
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    redirect(`/player-login?next=${encodeURIComponent(`/g/${groupId}/polls/new`)}`);
  }

  const domainRepo = getActionRepository();
  const group = await domainRepo.getGroup(groupId);
  if (!group) {
    redirect("/players/groups");
  }

  const [canHost, canMember] = await Promise.all([
    isGroupPollHost(domainRepo, groupId, accountId),
    isGroupPollMember(domainRepo, groupId, accountId),
  ]);
  if (!canHost && !canMember) {
    redirect(`/g/${groupId}`);
  }

  const pollRepo = getPollRepository();
  const [eligible, existingPolls, savedCourts] = await Promise.all([
    getEligibleGroupAccountIds(domainRepo, groupId),
    pollRepo.listGroupPolls(groupId).catch(() => []),
    pollRepo.listSavedGroupCourts(groupId).catch(() => []),
  ]);
  const latestPoll = existingPolls[0] ?? null;
  const lastPollDefaults = latestPoll
    ? {
        title: latestPoll.poll.title,
        playAtIso: latestPoll.poll.playAt.toISOString(),
        votingDeadlineIso: latestPoll.poll.votingDeadline.toISOString(),
        options: latestPoll.options.map((opt) => ({
          courtName: opt.courtName,
          address: opt.address,
          latitude: opt.latitude,
          longitude: opt.longitude,
          mapUrl: opt.mapUrl,
        })),
      }
    : null;

  const pollType =
    !canHost || resolvedSearchParams.type === "open_signup" ? "open_signup" : "vote";

  return (
    <main className="min-h-screen p-4 sm:p-6 max-w-2xl mx-auto space-y-5 pb-24 text-black w-full">
      <div className="flex items-center gap-3">
        <Link
          href={`/g/${groupId}?tab=polls`}
          aria-label="Back to group"
          className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white border-2 border-black text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50"
        >
          <ChevronLeftIcon className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-black uppercase text-black leading-none">
            {pollType === "open_signup" ? "New Open Signup" : "New Court Poll"}
          </h1>
          <p className="text-xs font-bold text-neutral-600 mt-1">{group.name}</p>
        </div>
      </div>

      <CreatePollForm
        groupId={groupId}
        groupName={group.name}
        hostAccountId={accountId}
        members={eligible.members}
        lastPoll={lastPollDefaults}
        savedCourts={savedCourts}
        pollType={pollType}
      />
    </main>
  );
}
