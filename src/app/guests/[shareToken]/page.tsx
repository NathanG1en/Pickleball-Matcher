import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getActionRepository,
  getActivePlayerAccountId,
} from "@/app/actions/action-context";
import { GuestProfileActions } from "@/components/players/guest-profile-actions";
import { ChevronRightIcon, UsersIcon } from "@/components/ui/icons";
import { eloToDupr, formatDupr, getSkillTier } from "@/lib/domain/rating-display";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Guest Profile | Pickleball Matcher",
    robots: {
      index: false,
      follow: false,
    },
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export default async function GuestProfilePage({
  params,
}: {
  params: Promise<{ shareToken: string }>;
}) {
  const { shareToken } = await params;
  const repository = getActionRepository();
  const guest = await repository.getGuestAccountByShareToken(shareToken);

  if (!guest) {
    notFound();
  }

  const [guestGroups, viewerAccountId] = await Promise.all([
    repository.listGuestAccountGroups(guest.id),
    getActivePlayerAccountId(),
  ]);

  const activeGuestGroups = guestGroups.filter((g) => g.active);
  const activeGuestGroupIds = new Set(activeGuestGroups.map((g) => g.groupId));

  const viewerGroups = viewerAccountId
    ? await repository.listAccountGroups(viewerAccountId)
    : [];
  const viewerGroupIds = new Set(viewerGroups.map((g) => g.id));

  const sharedGroups = activeGuestGroups.filter((g) => viewerGroupIds.has(g.groupId));
  const organizableGroups = viewerGroups
    .filter((g) => (g.isHost || g.isOrganizer) && !activeGuestGroupIds.has(g.id))
    .map((g) => ({ id: g.id, name: g.name }));

  const dupr = eloToDupr(guest.rating);
  const tier = getSkillTier(dupr);
  const groupCount = activeGuestGroups.length;

  return (
    <main className="min-h-screen p-4 sm:p-6 lg:p-8">
      <div className="mx-auto max-w-xl md:max-w-2xl space-y-5">
        <header className="rounded-3xl border-2 border-black bg-[#FFFDF7] p-5 lg:p-6">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full border-2 border-black bg-[#E5E7EB] text-xl font-black text-black">
              {getInitials(guest.name)}
            </div>
            <div className="min-w-0 flex-1 space-y-1">
              <h1 className="truncate text-2xl font-black tracking-tight text-black">
                {guest.name}
              </h1>
              <p className="text-sm font-bold text-neutral-700">
                Guest profile
                {guest.gender ? ` · ${guest.gender === "male" ? "Male" : "Female"}` : ""}
                {groupCount > 0 ? ` · ${groupCount} ${groupCount === 1 ? "group" : "groups"}` : ""}
              </p>
            </div>
          </div>
        </header>

        <section className="rounded-3xl border-2 border-black bg-white p-5 space-y-4">
          <h2 className="text-base font-black text-black">Basic Stats</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-neutral-600">
                Estimated Rating
              </p>
              <p className="mt-1 text-3xl font-black text-black">{formatDupr(dupr)}</p>
              <p className="mt-0.5 text-xs font-bold text-neutral-700">{tier.name}</p>
            </div>
            <div className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-4">
              <p className="text-xs font-bold uppercase tracking-wide text-neutral-600">
                Rated Games
              </p>
              <p className="mt-1 text-3xl font-black text-black">{guest.ratedGamesPlayed}</p>
              <p className="mt-0.5 text-xs font-bold text-neutral-700">
                {guest.ratedGamesPlayed === 1 ? "game played" : "games played"}
              </p>
            </div>
          </div>
          <p className="text-xs font-medium text-neutral-600">
            Partner Chemistry, match history, and recaps only track registered player accounts.
          </p>
        </section>

        {sharedGroups.length > 0 && (
          <section className="rounded-3xl border-2 border-black bg-white p-5 space-y-3">
            <div className="flex items-center gap-2">
              <UsersIcon className="h-4 w-4 text-black" />
              <h2 className="text-base font-black text-black">Shared Groups</h2>
            </div>
            <div className="space-y-2">
              {sharedGroups.map((group) => (
                <Link
                  key={group.groupId}
                  href={`/g/${group.groupId}`}
                  className="flex items-center justify-between rounded-2xl border-2 border-black bg-[#FFFDF7] px-4 py-3 text-sm font-black text-black shadow-[3px_3px_0px_0px_#000] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
                >
                  <span className="truncate">{group.groupName}</span>
                  <ChevronRightIcon className="h-4 w-4 shrink-0" />
                </Link>
              ))}
            </div>
          </section>
        )}

        <GuestProfileActions
          guestAccountId={guest.id}
          guestName={guest.name}
          shareToken={guest.shareToken}
          isSignedIn={Boolean(viewerAccountId)}
          organizableGroups={organizableGroups}
        />
      </div>
    </main>
  );
}
