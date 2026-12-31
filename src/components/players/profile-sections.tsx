import type { ReactNode } from "react";
import Link from "next/link";
import { SynergyExplainerButton } from "@/components/players/synergy-explainer";
import { AvatarContent } from "@/components/players/avatar-content";
import { ChevronRightIcon, GlobeIcon, LockIcon, UsersIcon } from "@/components/ui/icons";
import { MobileScrollHeader, MobileScrollStatusPill } from "@/components/ui/mobile-scroll-header";
import { RellyMascot } from "@/components/ui/relly-mascot";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import { formatSynergyPercent, toSynergyPercent } from "@/lib/synergy/display";
import type { ProfileVisibilityLevel } from "@/lib/domain/types";

export function ProfileScrollHeader({
  name,
  username,
  avatarColor,
  avatarIcon,
  ratingLabel,
  backHref,
  children,
}: {
  readonly name: string;
  readonly username: string;
  readonly avatarColor?: string | null;
  readonly avatarIcon?: string | null;
  readonly ratingLabel?: string | null;
  readonly backHref?: string;
  readonly children: ReactNode;
}) {
  return (
    <MobileScrollHeader
      backHref={backHref}
      backLabel="Back to players"
      leading={
        <span
          aria-hidden="true"
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 border-ink font-display text-xs font-black text-ink ${getAvatarBgClass(name, avatarColor)}`}
        >
          <AvatarContent
            name={name}
            avatarIcon={avatarIcon}
            iconClassName="h-3.5 w-3.5 text-ink"
            fallbackText="P"
          />
        </span>
      }
      title={name}
      subtitle={`@${username}`}
      rightSlot={
        ratingLabel ? (
          <MobileScrollStatusPill label={ratingLabel} tone="accent" />
        ) : undefined
      }
    >
      {children}
    </MobileScrollHeader>
  );
}

export function ProfileVisibilityPill({
  visibility,
}: {
  visibility: ProfileVisibilityLevel | string;
}) {
  const bgClass =
    visibility === "everyone"
      ? "bg-white"
      : visibility === "group_members"
      ? "bg-indigo-100"
      : "bg-neutral-200";
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border-2 border-black ${bgClass} px-2.5 py-0.5 text-xs font-bold text-black`}
    >
      {visibility === "everyone" ? (
        <>
          <GlobeIcon className="h-3 w-3 shrink-0" />
          <span>Everyone</span>
        </>
      ) : visibility === "group_members" ? (
        <>
          <UsersIcon className="h-3 w-3 shrink-0" />
          <span>Group Members Only</span>
        </>
      ) : (
        <>
          <LockIcon className="h-3 w-3 shrink-0" />
          <span>Only You</span>
        </>
      )}
    </span>
  );
}

export function OverallStatsCard({
  sessionCount,
  wins,
  losses,
  winRatePercent,
  tone = "accent",
}: {
  sessionCount: number;
  wins: number;
  losses: number;
  winRatePercent: number;
  tone?: "accent" | "neutral";
}) {
  const cardBg = tone === "neutral" ? "bg-zinc-100" : "bg-surface";
  const trackBg = tone === "neutral" ? "bg-neutral-200" : "bg-neutral-100";
  const fillBg = tone === "neutral" ? "bg-neutral-700" : "bg-accent";
  return (
    <section
      aria-label="Overall stats"
      className={`rounded-2xl border-2 border-black ${cardBg} overflow-hidden`}
    >
      <div className="grid grid-cols-3 divide-x-2 divide-black/15 text-center">
        <div className="min-w-0 py-4 px-1">
          <div className="font-display text-3xl sm:text-4xl font-black text-black leading-none">
            {sessionCount}
          </div>
          <div className="text-[clamp(11px,0.75rem,14px)] font-bold text-neutral-600 mt-1">
            Sessions
          </div>
        </div>
        <div className="min-w-0 py-4 px-1">
          <div className="font-display text-3xl sm:text-4xl font-black text-black leading-none">
            {wins}
          </div>
          <div className="text-[clamp(11px,0.75rem,14px)] font-bold text-neutral-600 mt-1">
            Wins
          </div>
        </div>
        <div className="min-w-0 py-4 px-1">
          <div className="font-display text-3xl sm:text-4xl font-black text-black leading-none">
            {losses}
          </div>
          <div className="text-[clamp(11px,0.75rem,14px)] font-bold text-neutral-600 mt-1">
            Losses
          </div>
        </div>
      </div>
      <div className="border-t-2 border-black/15 px-4 py-2.5 flex items-center gap-3">
        <span className="text-xs font-mono font-black uppercase text-black whitespace-nowrap">
          {winRatePercent}% Win Rate
        </span>
        <div className={`flex-1 h-2.5 rounded-full border-2 border-black ${trackBg} overflow-hidden`}>
          <div
            className={`h-full ${fillBg} transition-[transform,background-color,box-shadow,border-color,color,opacity]`}
            style={{ width: `${Math.min(100, Math.max(0, winRatePercent))}%` }}
          />
        </div>
      </div>
    </section>
  );
}

export function BestPartnerCard({
  username,
  synergyScore,
  matchesPlayed,
  linkToProfile = false,
}: {
  username: string;
  synergyScore: number;
  matchesPlayed: number;
  linkToProfile?: boolean;
}) {
  const score = toSynergyPercent(synergyScore);
  const sign = formatSynergyPercent(score);
  const badgeTone =
    score > 0
      ? "bg-emerald-100 text-emerald-950"
      : score < 0
      ? "bg-rose-100 text-rose-950"
      : "bg-white text-black";

  return (
    <section className="rounded-2xl border-2 border-black bg-gradient-to-br from-accent to-warning p-5 flex flex-col justify-center">
      <div>
        <div className="flex items-center gap-1.5">
          <p className="font-subtitle text-xs font-extrabold text-neutral-900">
            Chemistry Spotlight
          </p>
          <SynergyExplainerButton />
        </div>
        <div className="mt-1.5 flex items-center justify-between gap-3">
          <h2 className="font-display text-2xl sm:text-3xl font-black uppercase leading-none text-black">
            Best Partner
          </h2>
          <span
            className={`inline-block shrink-0 rounded-full border-2 border-black px-3.5 py-1 font-mono text-sm sm:text-base font-extrabold uppercase ${badgeTone}`}
          >
            {sign} Synergy
          </span>
        </div>
        <div className="mt-2 flex items-center justify-between gap-3">
          <p className="font-mono text-sm font-bold text-neutral-900">
            {linkToProfile ? (
              <Link
                href={`/players/${encodeURIComponent(username)}`}
                className="underline hover:text-black"
              >
                @{username}
              </Link>
            ) : (
              <>@{username}</>
            )}
          </p>
          <p className="text-xs font-bold text-neutral-800">
            {matchesPlayed} {matchesPlayed === 1 ? "match" : "matches"} together
          </p>
        </div>
      </div>
    </section>
  );
}

export function NoPartnerYetCard({ message }: { message: string }) {
  return (
    <section className="rounded-2xl border-2 border-black bg-surface p-5 flex flex-col justify-center">
      <div>
        <div className="flex items-center gap-1.5">
          <p className="font-subtitle text-xs font-extrabold text-neutral-600">
            Chemistry Spotlight
          </p>
          <SynergyExplainerButton />
        </div>
        <h2 className="mt-1 font-display text-xl font-black uppercase text-neutral-800">
          No Partner Yet
        </h2>
        <p className="mt-1 text-xs font-bold text-neutral-600">{message}</p>
      </div>
    </section>
  );
}

export interface ProfileGroupSummary {
  id: string;
  name: string;
  playerCount: number;
}

export function ProfileGroupsCard({
  title,
  groups,
  showOwnerActions,
  emptyMessage,
}: {
  title: string;
  groups: readonly ProfileGroupSummary[];
  showOwnerActions: boolean;
  emptyMessage: string;
}) {
  return (
    <section className="rounded-2xl border-2 border-black bg-surface p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
          {title}
        </h2>
        {showOwnerActions && (
          <div className="flex flex-wrap gap-2">
            <Link
              href="/setup"
              className="inline-flex items-center justify-center text-center leading-tight rounded-xl border-2 border-black bg-accent px-3 py-1.5 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity]"
            >
              Create
            </Link>
            <Link
              href="/players/groups"
              className="inline-flex items-center justify-center text-center leading-tight rounded-xl border-2 border-black bg-white px-3 py-1.5 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity]"
            >
              Find groups
            </Link>
          </div>
        )}
      </div>
      {groups.length === 0 ? (
        <p className="text-sm font-bold text-neutral-600">{emptyMessage}</p>
      ) : (
        <ul className="space-y-2.5">
          {groups.map((group) => (
            <li key={group.id}>
              <Link
                href={`/g/${group.id}`}
                aria-label={`Go to ${group.name}`}
                title={`Go to ${group.name}`}
                className="group flex items-center justify-between gap-3 rounded-xl border-2 border-black bg-white px-4 py-3 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
              >
                <div className="min-w-0 flex-1">
                  <span className="block truncate font-black text-black group-hover:underline">
                    {group.name}
                  </span>
                  <span className="text-xs font-semibold text-neutral-600">
                    {group.playerCount} {group.playerCount === 1 ? "player" : "players"}
                  </span>
                </div>
                <div className="p-1 text-black group-hover:translate-x-0.5 transition-transform shrink-0">
                  <ChevronRightIcon className="w-5 h-5 stroke-[2.5]" />
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function ProfileRecapLinkCard({ year }: { readonly year: number }) {
  return (
    <div className="pt-10">
      <Link
        href="/recap"
        className="group relative flex items-center justify-between gap-3 rounded-2xl border-2 border-black bg-accent px-5 py-4 shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity]"
      >
        <RellyMascot
          pose="peek"
          size="md"
          className="absolute -top-[71px] right-4 sm:right-6 z-10"
        />
        <span className="font-display text-xl font-black uppercase leading-none text-black">
          Your {year} Recap
        </span>
        <ChevronRightIcon className="w-5 h-5 stroke-[2.5] text-black group-hover:translate-x-0.5 transition-transform" />
      </Link>
    </div>
  );
}
