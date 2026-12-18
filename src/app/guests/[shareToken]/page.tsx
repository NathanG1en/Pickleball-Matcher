import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  getActionRepository,
  getActivePlayerAccountId,
} from "@/app/actions/action-context";
import {
  GuestAddToGroupCard,
  GuestShareButton,
} from "@/components/players/guest-profile-actions";
import { ChevronRightIcon, LockIcon } from "@/components/ui/icons";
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
    <main className="min-h-screen p-4 sm:p-6 lg:p-8 pb-24">
      <div className="mx-auto max-w-2xl lg:max-w-6xl xl:max-w-7xl space-y-5">
        {/* Profile Header (mirrors normal player profile in muted gray) */}
        <header className="rounded-2xl border-2 border-black bg-[#F4F4F5] p-5 lg:p-7">
          <div className="min-w-0 flex-1 space-y-3">
            <div className="mb-3 flex items-center justify-between gap-3">
              <div
                aria-hidden="true"
                className="w-14 h-14 rounded-full border-2 border-black bg-neutral-300 text-neutral-900 font-display text-xl font-black flex items-center justify-center shrink-0 select-none"
              >
                {getInitials(guest.name)}
              </div>
              <GuestShareButton guestName={guest.name} shareToken={guest.shareToken} />
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <h1 className="font-display text-3xl sm:text-4xl font-black truncate text-black leading-none">
                  {guest.name}
                </h1>

                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-bold text-neutral-600">Guest profile</span>
                  {guest.gender && (
                    <>
                      <span aria-hidden="true" className="text-neutral-500 font-bold">·</span>
                      <span className="text-sm font-bold text-neutral-600">
                        {guest.gender === "male" ? "Male" : "Female"}
                      </span>
                    </>
                  )}
                  {groupCount > 0 && (
                    <>
                      <span aria-hidden="true" className="text-neutral-500 font-bold">·</span>
                      <span className="text-sm font-bold text-neutral-600">
                        {groupCount} {groupCount === 1 ? "group" : "groups"}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t-2 border-neutral-200 flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-neutral-600">
                    Skill Tier
                  </span>
                  <span className="text-sm sm:text-base font-black text-neutral-900">
                    {tier.name}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-neutral-600">
                    Rating
                  </span>
                  <span className="rounded-full border-2 border-black bg-neutral-200 px-3 py-0.5 font-mono text-sm sm:text-base font-black text-black">
                    {formatDupr(dupr)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Overall Stats Card (games visible, detailed record blurred) */}
        <section aria-label="Overall stats" className="rounded-2xl border-2 border-black bg-[#F4F4F5] overflow-hidden">
          <div className="grid grid-cols-3 divide-x-2 divide-black/15 text-center">
            <div className="min-w-0 py-4 px-1">
              <div className="font-display text-3xl sm:text-4xl font-black text-black leading-none">
                {guest.ratedGamesPlayed}
              </div>
              <div className="text-[clamp(11px,0.75rem,14px)] font-bold text-neutral-600 mt-1">
                Games
              </div>
            </div>
            <div className="min-w-0 py-4 px-1" aria-hidden="true">
              <div className="font-display text-3xl sm:text-4xl font-black text-neutral-500 leading-none blur-[6px] select-none">
                12
              </div>
              <div className="text-[clamp(11px,0.75rem,14px)] font-bold text-neutral-500 mt-1">
                Wins
              </div>
            </div>
            <div className="min-w-0 py-4 px-1" aria-hidden="true">
              <div className="font-display text-3xl sm:text-4xl font-black text-neutral-500 leading-none blur-[6px] select-none">
                8
              </div>
              <div className="text-[clamp(11px,0.75rem,14px)] font-bold text-neutral-500 mt-1">
                Losses
              </div>
            </div>
          </div>
          <div className="border-t-2 border-black/15 px-4 py-2.5 flex items-center gap-3">
            <span aria-hidden="true" className="text-xs font-mono font-black uppercase text-neutral-500 whitespace-nowrap blur-[5px] select-none">
              60.0% Win Rate
            </span>
            <div aria-hidden="true" className="flex-1 h-2.5 rounded-full border-2 border-neutral-400 bg-neutral-200 overflow-hidden blur-[2px]">
              <div className="h-full w-3/5 bg-neutral-400" />
            </div>
            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-neutral-600 whitespace-nowrap">
              <LockIcon className="h-3 w-3 shrink-0" />
              <span>Account only</span>
            </span>
          </div>
        </section>

        {/* Partner Chemistry Spotlight (blurred placeholder) */}
        <section
          aria-label="Chemistry spotlight unavailable for guests"
          className="relative rounded-2xl border-2 border-black bg-neutral-200/80 p-5 overflow-hidden"
        >
          <div aria-hidden="true" className="blur-[6px] select-none pointer-events-none opacity-65">
            <p className="font-subtitle text-xs font-extrabold text-neutral-700">Chemistry Spotlight</p>
            <div className="mt-1.5 flex items-center justify-between gap-3">
              <p className="font-display text-2xl sm:text-3xl font-black uppercase leading-none text-neutral-800">
                Best Partner
              </p>
              <span className="inline-block shrink-0 rounded-full border-2 border-neutral-600 bg-neutral-300 px-3.5 py-1 font-mono text-sm font-extrabold uppercase text-neutral-800">
                +14% Synergy
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="font-mono text-sm font-bold text-neutral-700">@teammate</p>
              <p className="text-xs font-bold text-neutral-700">8 matches together</p>
            </div>
          </div>
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#F4F4F5]/65 p-4 text-center">
            <div className="inline-flex items-center gap-1.5 text-sm font-black text-black">
              <LockIcon className="h-4 w-4 shrink-0" />
              <span>Partner Chemistry</span>
            </div>
            <p className="mt-1 max-w-md text-xs font-bold text-neutral-700">
              Chemistry only tracks registered player accounts. Link this guest to an account to unlock partner synergy.
            </p>
          </div>
        </section>

        {/* Bottom 2-Column Grid (mirrors normal player profile) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Right column: Groups & Actions */}
          <div className="space-y-5 lg:col-span-5 xl:col-span-4 order-1 lg:order-2">
            <section className="rounded-2xl border-2 border-black bg-[#F4F4F5] p-5">
              <h2 className="mb-3 font-subtitle text-sm sm:text-base font-extrabold text-black">
                Shared Groups
              </h2>
              {sharedGroups.length === 0 ? (
                <p className="text-xs font-bold text-neutral-600">
                  {viewerAccountId
                    ? "You don't share any active groups with this guest yet."
                    : "Sign in to see groups you share with this guest."}
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {sharedGroups.map((group) => (
                    <li key={group.groupId}>
                      <Link
                        href={`/g/${group.groupId}`}
                        className="group flex items-center justify-between gap-3 rounded-xl border-2 border-black bg-white px-4 py-3 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all cursor-pointer"
                      >
                        <span className="truncate font-black text-black group-hover:underline">
                          {group.groupName}
                        </span>
                        <ChevronRightIcon className="w-4 h-4 shrink-0 text-black" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <GuestAddToGroupCard
              guestAccountId={guest.id}
              guestName={guest.name}
              organizableGroups={organizableGroups}
            />

            {!viewerAccountId && (
              <section className="rounded-2xl border-2 border-black bg-[#F4F4F5] p-5 space-y-3">
                <div className="space-y-1">
                  <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
                    Is this you?
                  </h2>
                  <p className="text-xs font-bold text-neutral-600">
                    Create a free account and share your <span className="text-black">@username</span> with
                    your organizer to link your games and unlock the full profile.
                  </p>
                </div>
                <Link
                  href="/player-signup"
                  className="inline-flex w-full items-center justify-center rounded-xl border-2 border-black bg-neutral-900 px-4 py-2.5 text-sm font-black text-white shadow-[2px_2px_0px_0px_#000] transition-transform hover:bg-black active:translate-y-0.5"
                >
                  Create Free Account
                </Link>
              </section>
            )}
          </div>

          {/* Left column: Blurred Rating Trend & Activity */}
          <div className="space-y-5 lg:col-span-7 xl:col-span-8 order-2 lg:order-1">
            {/* Rating Trend (blurred) */}
            <section
              aria-label="Rating history unavailable for guests"
              className="relative rounded-2xl border-2 border-black bg-[#F4F4F5] p-5 overflow-hidden"
            >
              <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-neutral-700 mb-3">
                Rating Trend
              </h2>
              <div aria-hidden="true" className="blur-[6px] select-none pointer-events-none opacity-65">
                <svg viewBox="0 0 360 110" className="w-full h-28" fill="none">
                  <line x1="0" y1="25" x2="360" y2="25" stroke="#d4d4d8" strokeWidth="1" />
                  <line x1="0" y1="60" x2="360" y2="60" stroke="#d4d4d8" strokeWidth="1" />
                  <line x1="0" y1="95" x2="360" y2="95" stroke="#d4d4d8" strokeWidth="1" />
                  <polyline
                    points="10,85 75,72 140,76 205,54 270,42 345,28"
                    stroke="#52525b"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#F4F4F5]/65 p-4 text-center">
                <div className="inline-flex items-center gap-1.5 text-sm font-black text-black">
                  <LockIcon className="h-4 w-4 shrink-0" />
                  <span>Rating History</span>
                </div>
                <p className="mt-1 max-w-sm text-xs font-bold text-neutral-700">
                  Match-by-match rating charts unlock when linked to a registered account.
                </p>
              </div>
            </section>

            {/* Recent Activity (blurred) */}
            <section
              aria-label="Recent activity unavailable for guests"
              className="relative rounded-2xl border-2 border-black bg-[#F4F4F5] p-5 overflow-hidden"
            >
              <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-neutral-700 mb-3">
                Recent Activity
              </h2>
              <div aria-hidden="true" className="space-y-2.5 blur-[6px] select-none pointer-events-none opacity-65">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between rounded-xl border-2 border-neutral-400 bg-neutral-200 px-4 py-3"
                  >
                    <div className="space-y-1">
                      <div className="h-3.5 w-32 rounded bg-neutral-500" />
                      <div className="h-2.5 w-24 rounded bg-neutral-400" />
                    </div>
                    <div className="h-5 w-14 rounded-full bg-neutral-400" />
                  </div>
                ))}
              </div>
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#F4F4F5]/65 p-4 text-center">
                <div className="inline-flex items-center gap-1.5 text-sm font-black text-black">
                  <LockIcon className="h-4 w-4 shrink-0" />
                  <span>Past Sessions</span>
                </div>
                <p className="mt-1 max-w-sm text-xs font-bold text-neutral-700">
                  Session history, match scores, and recaps unlock when linked to a registered account.
                </p>
              </div>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}
