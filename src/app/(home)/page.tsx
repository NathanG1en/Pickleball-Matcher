import { Suspense } from "react";
import Link from "next/link";
import { HomePickleball } from "@/components/home/home-pickleball";
import { BouncingPickleballLoader } from "@/components/ui/bouncing-pickleball-loader";
import { Skeleton, SkeletonCard } from "@/components/ui/skeleton";
import { buttonVariants } from "@/components/ui/button";
import { MobileScrollHeader } from "@/components/ui/mobile-scroll-header";
import { HomeRecapCard } from "@/components/home/home-recap-card";
import { HomeRecapPortal } from "@/components/home/home-recap-portal";
import {
  defaultDependencies,
  getActivePlayerAccount,
  getActionRepository,
} from "@/app/actions/action-context";
import { viewOpenPlaySession } from "@/lib/sessions/open-play-auto-close";
import {
  LiveSessionsHome,
  YourGroupsHome,
  type HomeGroupSummary,
} from "@/components/home/your-groups-home";
import {
  HomeCourtPolls,
  type HomeCourtPollSummary,
} from "@/components/home/home-court-polls";
import { getPollRepository } from "@/lib/polls/context";
import {
  hasAccountVotedInPoll,
  selectActiveVotablePollsForAccount,
} from "@/lib/polls/active";
import type { DomainRepository } from "@/lib/domain/repositories";
import type { PlayerAccountRecord } from "@/lib/domain/types";
import { hasSeenRecapYear } from "@/lib/preferences/ui-preferences";
import { canViewRecap, RECAP_YEAR } from "@/lib/recap/access";
import { ChevronRightIcon, UsersIcon, SearchIcon, ZapIcon } from "@/components/ui/icons";
import { RellyMascot } from "@/components/ui/relly-mascot";


async function getGuestGroups(): Promise<Record<string, string>> {
  try {
    const { getGuestGroupPlayerIds } = await import("@/lib/auth/guest-session");
    return await getGuestGroupPlayerIds();
  } catch {
    return {};
  }
}

/** Groups this device belongs to, from the player account and any guest joins, with their live session. */
async function loadHomeGroups(
  repo: DomainRepository,
  playerAccountId: string | null,
  excludeGroupId: string | undefined,
): Promise<HomeGroupSummary[]> {
  const byId = new Map<string, string>();
  if (playerAccountId) {
    for (const group of await repo.listAccountGroups(playerAccountId))
      byId.set(group.id, group.name);
  }
  const guestGroups = await getGuestGroups();
  await Promise.all(
    Object.entries(guestGroups).map(async ([groupId, playerId]) => {
      if (byId.has(groupId)) return;
      const [group, players] = await Promise.all([
        repo.getGroup(groupId),
        repo.listPlayers(groupId),
      ]);
      if (group && players.some((player) => player.id === playerId && player.active))
        byId.set(group.id, group.name);
    }),
  );
  if (excludeGroupId) byId.delete(excludeGroupId);

  const now = defaultDependencies.now();
  const groups = await Promise.all(
    [...byId].map(async ([id, name]): Promise<HomeGroupSummary> => {
      let active = (await repo.listSessions(id)).find((session) => session.status === "active");
      if (active?.type === "open_play") {
        // Viewing the home page never writes (#231, #331): check inactivity read-only.
        const syncGames = await repo.listOpenPlaySyncGames(active.id);
        const viewed = viewOpenPlaySession(active, syncGames, now);
        active = viewed.status === "active" ? viewed : undefined;
      }
      return {
        id,
        name,
        liveSession: active
          ? {
              id: active.id,
              roundNumber: active.currentRoundNumber,
              type: active.type === "open_play" ? "open_play" : "regular",
            }
          : null,
      };
    }),
  );
  // Live groups first, then alphabetical.
  return groups.sort(
    (a, b) =>
      Number(Boolean(b.liveSession)) - Number(Boolean(a.liveSession)) ||
      a.name.localeCompare(b.name),
  );
}

/** Active court polls that the signed-in account can currently vote in across all their groups. */
async function loadHomeCourtPolls(
  groups: readonly { id: string; name: string }[],
  playerAccountId: string,
): Promise<HomeCourtPollSummary[]> {
  if (groups.length === 0) return [];
  const pollRepo = getPollRepository();
  const groupNameById = new Map(groups.map((g) => [g.id, g.name]));
  const perGroup = await Promise.all(
    groups.map(async (g) => {
      try {
        return await pollRepo.listGroupPolls(g.id);
      } catch {
        return [];
      }
    }),
  );
  const active = selectActiveVotablePollsForAccount(perGroup.flat(), playerAccountId);
  return active.map((item): HomeCourtPollSummary => {
    const confirmedOption = item.poll.confirmedOptionId
      ? item.options.find((opt) => opt.id === item.poll.confirmedOptionId)
      : null;
    return {
      pollId: item.poll.id,
      groupId: item.poll.groupId,
      groupName: groupNameById.get(item.poll.groupId) ?? "Group",
      pollType: item.poll.pollType,
      title: item.poll.title,
      status: item.poll.status === "confirmed" ? "confirmed" : "published",
      isVotingOpen: item.isVotingOpen,
      viewerVoted: hasAccountVotedInPoll(item, playerAccountId),
      confirmedCourtName: confirmedOption?.courtName ?? null,
      slotCount: item.options.length,
      playAtIso: item.poll.playAt.toISOString(),
      votingDeadlineIso: item.poll.votingDeadline.toISOString(),
      totalResponded: item.totalResponded,
      audienceCount: item.audience.length,
    };
  });
}

export default function HomePage({
  searchParams,
}: {
  searchParams?: Promise<{ recapPortal?: string }>;
} = {}) {
  return (
    <Suspense fallback={<BouncingPickleballLoader fullScreen label="Warming up…" />}>
      <HomeContent searchParams={searchParams} />
    </Suspense>
  );
}

async function HomeLiveAndPollsSection({
  groupsPromise,
  playerAccountId,
}: {
  groupsPromise: Promise<HomeGroupSummary[]>;
  playerAccountId: string;
}) {
  const homeGroups = await groupsPromise;
  let homePolls: HomeCourtPollSummary[] = [];
  try {
    homePolls = await loadHomeCourtPolls(homeGroups, playerAccountId);
  } catch {
    homePolls = [];
  }
  return (
    <>
      {/* 1. Live Sessions Banner (if any live games in progress) */}
      <LiveSessionsHome groups={homeGroups} />

      {/* 1b. Active Court Polls Banner (only open polls the viewer can vote in) */}
      <HomeCourtPolls polls={homePolls} />
    </>
  );
}

async function HomeGroupsSection({
  groupsPromise,
}: {
  groupsPromise: Promise<HomeGroupSummary[]>;
}) {
  const homeGroups = await groupsPromise;
  return <YourGroupsHome groups={homeGroups} />;
}

function HomeGroupsSkeleton() {
  return (
    <section aria-label="Loading groups" aria-busy="true" role="status" className="space-y-3">
      <Skeleton className="h-6 w-32" />
      <SkeletonCard className="p-4 space-y-2.5">
        <Skeleton className="h-5 w-44" />
        <Skeleton className="h-4 w-28" />
      </SkeletonCard>
    </section>
  );
}

async function HomeContent({
  searchParams,
}: {
  searchParams?: Promise<{ recapPortal?: string }>;
}) {
  const resolvedSearchParams = await (searchParams ?? Promise.resolve<{ recapPortal?: string }>({}));
  const forcePortalPreview =
    process.env.NODE_ENV === "development" && resolvedSearchParams.recapPortal === "1";
  let playerAccount: PlayerAccountRecord | null = null;
  let repo: DomainRepository | null = null;

  try {
    repo = getActionRepository();
    playerAccount = await getActivePlayerAccount();
  } catch {
    // Fallback in non-db environments
  }

  // When not signed in: show ONLY the welcome hero and sign in / create account options
  const heroHeader = (
    <>
      {/* Distinctive Barlow Condensed Display Heading */}
      <div className="space-y-1.5 sm:space-y-2">
        <h1
          id="home-title"
          className="font-display text-[2.5rem] sm:text-5xl lg:text-6xl font-black text-black tracking-tight leading-[0.92] uppercase max-w-2xl mx-auto"
        >
          FAIR ROUNDS.
          <br />
          <span className="inline-block mt-1.5 sm:mt-2 bg-accent text-black px-3.5 sm:px-4 py-0.5 sm:py-1 border-2 border-black rounded-xl -rotate-1">
            FRESH PARTNERS.
          </span>
        </h1>
        <p className="text-base sm:text-base text-neutral-800 font-medium leading-relaxed max-w-sm mx-auto pt-1">
          Fair sit-outs, varied partners, balanced games.
        </p>
      </div>

      {/* Interactive Pickleball Divider */}
      <div className="flex items-center justify-center gap-3 py-1 w-full max-w-xs sm:max-w-lg lg:max-w-xl mx-auto">
        <div className="h-0.5 flex-1 bg-black/20 rounded-full" aria-hidden="true" />
        <HomePickleball />
        <div className="h-0.5 flex-1 bg-black/20 rounded-full" aria-hidden="true" />
      </div>
    </>
  );

  if (!playerAccount) {
    return (
      <main className="flex-1 w-full flex flex-col justify-center px-4 py-6 sm:py-12 max-w-2xl mx-auto">
        {/* Welcome / Hero Section with combined Sign In & Registration actions */}
        <MobileScrollHeader
          align="left"
          leading={<RellyMascot pose="short" size="xs" />}
          title="Relly"
          rightSlot={
            <Link
              href="/player-login"
              className={buttonVariants({
                variant: "primary",
                size: "sm",
                className: "min-h-9 px-3 py-1 text-xs font-bold",
              })}
            >
              Sign In
            </Link>
          }
        >
          <div className="flex flex-col items-center">
            <section
              className="w-full text-center space-y-4 sm:space-y-6 rounded-3xl border-2 border-black bg-surface p-5 pb-10 sm:p-8 sm:pb-12"
              aria-labelledby="home-title"
            >
              {heroHeader}

              {/* Combined Sign In & Create Account Actions */}
              <div className="pt-2 max-w-md mx-auto space-y-3">
                <Link
                  href="/player-login"
                  className={buttonVariants({
                    variant: "primary",
                    size: "lg",
                    className: "w-full rounded-2xl font-bold",
                  })}
                >
                  Sign In to Play →
                </Link>
                <Link
                  href="/player-signup"
                  className={buttonVariants({
                    variant: "secondary",
                    size: "md",
                    className: "w-full rounded-2xl font-bold",
                  })}
                >
                  Create an Account
                </Link>
              </div>
            </section>
            <RellyMascot
              pose="wave"
              size="xl"
              className="pointer-events-none relative z-10 -mt-5"
            />
          </div>
        </MobileScrollHeader>
      </main>
    );
  }

  const homeGroupsPromise: Promise<HomeGroupSummary[]> = repo
    ? loadHomeGroups(repo, playerAccount.id, undefined).catch(() => [])
    : Promise.resolve([]);

  const recapAvailable = canViewRecap(playerAccount.username);
  const showRecapPortal =
    recapAvailable &&
    (forcePortalPreview || !hasSeenRecapYear(playerAccount.uiPreferences, RECAP_YEAR));

  const homeContent = (
    <main className="min-h-full px-4 py-6 sm:py-8 max-w-4xl mx-auto space-y-6 sm:space-y-8">
      <Suspense fallback={null}>
        <HomeLiveAndPollsSection
          groupsPromise={homeGroupsPromise}
          playerAccountId={playerAccount.id}
        />
      </Suspense>

      {/* Recovery Email Prompt for Users without a connected or verified email */}

      {/* 3. Hero Section: Refined brand introduction with compact profile footer */}
      <MobileScrollHeader
        align="left"
        leading={<RellyMascot pose="short" size="xs" />}
        title="Relly"
      >
        <section
          className="text-center space-y-4 sm:space-y-5 rounded-3xl border-2 border-black bg-surface p-5 sm:p-7"
          aria-labelledby="home-title"
        >
          {heroHeader}

          {/* Subtle, horizontally aligned profile footer row */}
          <div
            aria-label="Account status"
            className="pt-1.5 sm:pt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-3.5 sm:gap-4 w-full max-w-3xl mx-auto px-1 sm:px-2"
          >
            <div className="flex items-center gap-2.5 text-left min-w-[120px] flex-1">
              <span className="w-8 h-8 rounded-full bg-accent border-2 border-black flex items-center justify-center font-display font-black text-sm text-black shrink-0">
                {playerAccount.username.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="text-xs sm:text-xs font-bold text-neutral-600 leading-none">
                  Playing as
                </p>
                <p className="text-sm sm:text-base font-bold text-black leading-tight mt-0.5 truncate">
                  @{playerAccount.username}
                </p>
              </div>
            </div>
            <Link
              href="/players"
              className="inline-flex items-center justify-center text-center leading-tight px-3.5 py-2 rounded-xl bg-accent hover:bg-accent-hover text-black font-bold text-sm sm:text-sm border-2 border-black shadow-[2.5px_2.5px_0px_0px_#000] hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] shrink-0 cursor-pointer"
            >
              View Profile →
            </Link>
          </div>
        </section>
      </MobileScrollHeader>

      {/* 4. Pickleball Recap Entry Card */}
      {recapAvailable && <HomeRecapCard year={RECAP_YEAR} />}

      {/* 5. Your Groups Section */}
      <Suspense fallback={<HomeGroupsSkeleton />}>
        <HomeGroupsSection groupsPromise={homeGroupsPromise} />
      </Suspense>

      {/* 6. Main Action Cards: Cohesive, Refined 3-Card Layout */}
      <section aria-label="Main actions" className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Action 1: Find Groups */}
          <Link
            href="/players/groups"
            data-tour="home-find-groups"
            className="group flex flex-col p-5 sm:p-6 rounded-2xl border-2 border-black bg-surface hover:bg-white shadow-[3px_3px_0px_0px_#000] hover:shadow-[5px_5px_0px_0px_#000] hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] font-bold cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 shrink-0 rounded-xl bg-warning border-2 border-black flex items-center justify-center text-black">
                  <UsersIcon className="w-5 h-5 stroke-[2.5]" />
                </span>
                <h3 className="font-display text-2xl font-black uppercase text-black leading-tight">
                  Find Groups
                </h3>
              </div>
              <ChevronRightIcon className="h-5 w-5 shrink-0 stroke-[2.5] text-black mt-1 group-hover:translate-x-0.5 transition-transform" />
            </div>
            <p className="text-xs text-neutral-600 font-medium mt-3 leading-relaxed">
              Discover recurring pickleball groups and join rosters.
            </p>
          </Link>

          {/* Action 2: Find Players */}
          <Link
            href="/players/find"
            className="group flex flex-col p-5 sm:p-6 rounded-2xl border-2 border-black bg-surface hover:bg-white shadow-[3px_3px_0px_0px_#000] hover:shadow-[5px_5px_0px_0px_#000] hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] font-bold cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 shrink-0 rounded-xl bg-accent border-2 border-black flex items-center justify-center text-black">
                  <SearchIcon className="w-5 h-5 stroke-[2.5]" />
                </span>
                <h3 className="font-display text-2xl font-black uppercase text-black leading-tight">
                  Find Players
                </h3>
              </div>
              <ChevronRightIcon className="h-5 w-5 shrink-0 stroke-[2.5] text-black mt-1 group-hover:translate-x-0.5 transition-transform" />
            </div>
            <p className="text-xs text-neutral-600 font-medium mt-3 leading-relaxed">
              Search players by name or @username.
            </p>
          </Link>

          {/* Action 3: Create A Group */}
          <Link
            href="/setup"
            className="group flex flex-col p-5 sm:p-6 rounded-2xl border-2 border-black bg-surface hover:bg-white shadow-[3px_3px_0px_0px_#000] hover:shadow-[5px_5px_0px_0px_#000] hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] font-bold cursor-pointer"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-10 h-10 shrink-0 rounded-xl bg-sky border-2 border-black flex items-center justify-center text-black">
                  <ZapIcon className="w-5 h-5" />
                </span>
                <h3 className="font-display text-2xl font-black uppercase text-black leading-tight">
                  Create A Group
                </h3>
              </div>
              <ChevronRightIcon className="h-5 w-5 shrink-0 stroke-[2.5] text-black mt-1 group-hover:translate-x-0.5 transition-transform" />
            </div>
            <p className="text-xs text-neutral-600 font-medium mt-3 leading-relaxed">
              Invite members and track your sessions.
            </p>
          </Link>
        </div>
      </section>

    </main>
  );

  if (showRecapPortal) {
    return (
      <HomeRecapPortal
        year={RECAP_YEAR}
        playerName={playerAccount.name}
        persistSeen={!forcePortalPreview}
      >
        {homeContent}
      </HomeRecapPortal>
    );
  }

  return homeContent;
}
