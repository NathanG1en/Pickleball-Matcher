import { DomainError } from "@/lib/domain/errors";
import React from "react";
import { redirect } from "next/navigation";

import {
  defaultDependencies,
  getActionRepository,
  getActionSessionService,
  getCachedPlayerAccount,
} from "@/app/actions/action-context";
import { can, getGroupAccess } from "@/app/actions/group-access";
import { viewOpenPlaySession } from "@/lib/sessions/open-play-auto-close";
import { SessionManagerClient } from "./session-manager-client";
import { OpenPlayManagerClient } from "./open-play-manager-client";
import type { RoundProposal } from "@/lib/domain/types";
import { buildPairSynergies } from "@/lib/synergy/lineup";
import { defaultLineupSeed } from "@/lib/rounds/lineup-seed";

export default async function ActiveSessionPage({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string; sessionId: string }>;
  searchParams?: Promise<{ from?: string }>;
}) {
  const { groupId, sessionId } = await params;
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const isFromProfile = resolvedSearchParams?.from === "profile";
  const repository = getActionRepository();
  // Who the viewer is to this group, decided by the group policy (#226).
  const access = await getGroupAccess(groupId);
  const { accountId } = access;
  const [group, sessionRecord, players, startedRounds, attendance, isAccountOrganizer, guestPlayerId] = await Promise.all([
    access.group(),
    repository.getSession(sessionId),
    access.roster(),
    repository.listStartedRounds(sessionId),
    repository.listAttendance(sessionId),
    access.isOrganizer(),
    access.guestPlayerId(),
  ]);

  if (!group || !sessionRecord || sessionRecord.groupId !== groupId) {
    redirect(`/g/${groupId}`);
  }

  const isOrganizer = isAccountOrganizer;
  const isMember = await access.isMember();
  const viewerPlayer = accountId
    ? players.find((p) => p.accountId === accountId)
    : (guestPlayerId ? players.find((p) => p.id === guestPlayerId) : undefined);

  if (!isOrganizer && !isMember) {
    const sessionPath = `/g/${groupId}/sessions/${sessionId}`;
    if (!accountId) {
      // Members sign in and land straight on the session; the sign-in page offers joining too.
      redirect(`/player-login?next=${encodeURIComponent(sessionPath)}`);
    }
    // Signed in but not in the group: offer to join, then continue to the shared session.
    redirect(`/g/${groupId}/join?next=${encodeURIComponent(sessionPath)}`);
  }

  const isHost = await access.isHost();

  if (sessionRecord.type === "open_play") {
    // Open play games belong to the session (#230). Viewing never writes (#231): a session
    // past the inactivity window is shown closed.
    const games = await repository.listSessionGames(sessionId);
    const effectiveSession = viewOpenPlaySession(sessionRecord, games, defaultDependencies.now());
    const canReviseCompletedSession = (await can(access, "revise_completed_session", {
      endedAt: effectiveSession.endedAt,
      now: defaultDependencies.now(),
    })).allowed;
    return (
      <main className="w-full min-h-dvh overflow-x-clip p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-xl md:max-w-3xl lg:max-w-6xl xl:max-w-7xl mx-auto space-y-6 text-black">
        <OpenPlayManagerClient
          groupId={groupId}
          groupName={group.name}
          session={effectiveSession}
          players={players}
          attendance={attendance}
          games={games}
          isOrganizer={isOrganizer}
          isHost={isHost}
          isMember={isMember}
          canReviseCompletedSession={canReviseCompletedSession}
          currentViewerPlayerId={viewerPlayer?.id ?? null}
          isFromProfile={isFromProfile}
        />
      </main>
    );
  }

  const canReviseCompletedSession = (await can(access, "revise_completed_session", {
    endedAt: sessionRecord.endedAt,
    now: defaultDependencies.now(),
  })).allowed;

  const accountIds = [...new Set(players.flatMap((player) => player.accountId ? [player.accountId] : []))];
  const [allRequests, rawPairSynergies, viewerAccount] = await Promise.all([
    repository.listPartnerRequests(sessionId),
    accountIds.length >= 2 ? repository.listPairSynergies(accountIds) : Promise.resolve([]),
    accountId ? getCachedPlayerAccount(accountId) : Promise.resolve(null),
  ]);
  const partnerRequests = isOrganizer ? allRequests : allRequests.filter(request => request.requesterPlayerId === viewerPlayer?.id || request.partnerPlayerId === viewerPlayer?.id);
  const pairSynergies = buildPairSynergies(rawPairSynergies);

  let initialProposal: RoundProposal | null = null;
  let initialProposalError: string | null = null;
  const latestStarted = startedRounds.at(-1);
  const isRoundInProgress = latestStarted && latestStarted.round.status === "started";

  if (sessionRecord.status !== "completed" && !isRoundInProgress && isOrganizer) {
    try {
      const sessionService = getActionSessionService();
      // Same seed on every load (and every organizer device) until the inputs change.
      const nextRoundNumber = (startedRounds.at(-1)?.round.roundNumber ?? 0) + 1;
      initialProposal = sessionService.proposeRoundFromSnapshot(
        { session: sessionRecord, players, attendance, rounds: startedRounds },
        defaultLineupSeed(sessionRecord.id, nextRoundNumber),
      );
    } catch (error) {
      if (error instanceof DomainError) initialProposalError = error.message;
      // In case not enough players or state error, proposal will remain null
      initialProposal = null;
    }
  }

  return (
    <main className="w-full min-h-dvh overflow-x-clip p-4 sm:p-6 lg:p-8 pb-24 md:pb-8 max-w-xl md:max-w-3xl lg:max-w-6xl xl:max-w-7xl mx-auto space-y-6 text-black">
      <SessionManagerClient
        groupId={groupId}
        groupName={group.name}
        session={sessionRecord}
        players={players}
        attendance={attendance}
        startedRounds={startedRounds}
        partnerRequests={partnerRequests}
        initialProposal={initialProposal}
        initialProposalError={initialProposalError}
        canManage={isOrganizer}
        canReviseCompletedSession={canReviseCompletedSession}
        currentViewerPlayerId={viewerPlayer?.id ?? null}
        pairSynergies={pairSynergies}
        isOrganizer={isOrganizer}
        isHost={isHost}
        isFromProfile={isFromProfile}
        initialUiPreferences={viewerAccount?.uiPreferences ?? null}
      />
    </main>
  );
}
