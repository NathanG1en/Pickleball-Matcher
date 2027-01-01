import React from "react";
import { notFound, redirect } from "next/navigation";

import {
  getActionRepository,
} from "@/app/actions/action-context";
import { getGroupAccess } from "@/app/actions/group-access";
import { JoinGroupClient } from "./join-group-client";

/** Only same-group paths are honoured, so a crafted link can't bounce players elsewhere. */
function safeContinuePath(groupId: string, next: string | undefined): string | null {
  if (!next || !next.startsWith(`/g/${groupId}/`) || next.includes("//") || next.includes("\\")) return null;
  return next;
}

export default async function JoinGroupPage({
  params,
  searchParams,
}: {
  params: Promise<{ groupId: string }>;
  searchParams?: Promise<{ next?: string }>;
}) {
  const { groupId } = await params;
  const continueTo = safeContinuePath(groupId, (await searchParams)?.next);
  const repository = getActionRepository();
  const group = await repository.getGroup(groupId);

  if (!group) {
    notFound();
  }

  // Who the viewer is to this group, decided by the group policy (#226).
  const players = await repository.listPlayers(groupId);
  const access = await getGroupAccess(groupId, { group, roster: players });
  const { accountId } = access;

  const account = accountId ? await repository.getPlayerAccount(accountId) : null;
  const isOrganizer = await access.isOrganizer();
  const isAccountMember = Boolean(await access.accountPlayer());
  const guestPlayer = await access.guestPlayer();

  // A member returning from sign-in should continue to the shared destination without another confirmation screen.
  if (continueTo && (isOrganizer || isAccountMember || guestPlayer)) {
    redirect(continueTo);
  }

  return (
    <main className="min-h-dvh p-4 sm:p-6 flex items-center justify-center text-black">
      <JoinGroupClient
        groupId={groupId}
        groupName={group.name}
        isPublic={group.isPublic === true}
        activePlayerCount={players.filter((p) => p.active).length}
        account={
          account
            ? {
                id: account.id,
                  username: account.username,
                name: account.name,
              }
            : null
        }
        isOrganizer={isOrganizer}
        isAccountMember={isAccountMember}
        guestPlayer={guestPlayer ? { id: guestPlayer.id, name: guestPlayer.name } : null}
        continueTo={continueTo}
      />
    </main>
  );
}

