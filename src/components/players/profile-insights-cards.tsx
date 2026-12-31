import Link from "next/link";
import { ChevronRightIcon } from "@/components/ui/icons";
import { formatSynergyPercent, toSynergyPercent } from "@/lib/synergy/display";
import type {
  ActivityCadenceInsight,
  PartnerInsight,
  RivalInsight,
} from "@/lib/players/profile-insights";

function PartnerListRow({
  partner,
  showSynergy,
}: {
  readonly partner: PartnerInsight;
  readonly showSynergy: boolean;
}) {
  const synergyPercent =
    partner.synergyScore !== null ? toSynergyPercent(partner.synergyScore) : null;

  return (
    <Link
      href={`/players/${encodeURIComponent(partner.username)}`}
      className="group flex items-center justify-between gap-3 py-3 first:pt-3.5 last:pb-0.5 hover:opacity-80 transition-opacity cursor-pointer"
    >
      <div className="min-w-0">
        <p className="font-extrabold text-base text-black truncate leading-snug group-hover:underline">
          {partner.name}
        </p>
        <p className="font-mono text-xs font-semibold text-neutral-600 truncate">
          @{partner.username} · {partner.matchesPlayed}{" "}
          {partner.matchesPlayed === 1 ? "game" : "games"} · {partner.winRate}% W
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {showSynergy && synergyPercent !== null ? (
          <span
            className={`rounded-full border-2 border-black px-3 py-0.5 font-mono text-xs font-black ${
              synergyPercent > 0
                ? "bg-accent text-black"
                : synergyPercent < 0
                  ? "bg-rose-100 text-rose-950"
                  : "bg-white text-black"
            }`}
          >
            {formatSynergyPercent(synergyPercent)}
          </span>
        ) : (
          <span className="rounded-full border-2 border-black bg-accent px-3 py-0.5 font-mono text-xs font-black text-black">
            {partner.winRate}%
          </span>
        )}
        <ChevronRightIcon className="h-4 w-4 stroke-[2.5] text-black group-hover:translate-x-0.5 transition-transform" />
      </div>
    </Link>
  );
}

function RivalCard({
  label,
  rival,
  tone,
}: {
  readonly label: string;
  readonly rival: RivalInsight;
  readonly tone: "tough" | "fav";
}) {
  return (
    <Link
      href={`/players/${encodeURIComponent(rival.username)}`}
      className="group flex items-center justify-between gap-3 py-3.5 hover:opacity-80 transition-opacity cursor-pointer"
    >
      <div className="min-w-0">
        <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-600">{label}</p>
        <p className="mt-0.5 font-extrabold text-base text-black truncate group-hover:underline">
          {rival.name}
        </p>
        <p className="font-mono text-xs font-semibold text-neutral-600 truncate">@{rival.username}</p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <div className="text-right">
          <span
            className={`inline-block rounded-full border-2 border-black px-3 py-0.5 font-mono text-xs font-black ${
              tone === "fav" ? "bg-accent text-black" : "bg-warning text-black"
            }`}
          >
            {rival.wins}W–{rival.losses}L
          </span>
          <p className="mt-1 font-mono text-xs font-semibold text-neutral-600">{rival.winRate}% W</p>
        </div>
        <ChevronRightIcon className="h-4 w-4 stroke-[2.5] text-black group-hover:translate-x-0.5 transition-transform" />
      </div>
    </Link>
  );
}

export function PartnersInsightsSection({
  topChemistryPartners,
  mostPlayedPartners,
  rivals,
}: {
  readonly topChemistryPartners: readonly PartnerInsight[];
  readonly mostPlayedPartners: readonly PartnerInsight[];
  readonly rivals: {
    readonly toughest: RivalInsight | null;
    readonly favorite: RivalInsight | null;
  };
}) {
  const hasAnyPartners = topChemistryPartners.length > 0 || mostPlayedPartners.length > 0;
  const hasRivals = Boolean(rivals.toughest || rivals.favorite);

  return (
    <div className="space-y-5" data-testid="profile-partners-insights">
      {topChemistryPartners.length > 0 && (
        <section className="rounded-2xl border-2 border-black bg-surface p-5">
          <div className="pb-3.5">
            <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
              Top Chemistry Partners
            </h2>
          </div>
          <div className="border-t-2 border-black divide-y divide-divider">
            {topChemistryPartners.map((partner) => (
              <PartnerListRow key={partner.accountId} partner={partner} showSynergy={true} />
            ))}
          </div>
        </section>
      )}

      {mostPlayedPartners.length > 0 && (
        <section className="rounded-2xl border-2 border-black bg-surface p-5">
          <div className="pb-3.5">
            <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
              Most Played With
            </h2>
          </div>
          <div className="border-t-2 border-black divide-y divide-divider">
            {mostPlayedPartners.map((partner) => (
              <PartnerListRow key={partner.accountId} partner={partner} showSynergy={false} />
            ))}
          </div>
        </section>
      )}

      {hasRivals && (
        <section className="rounded-2xl border-2 border-black bg-surface p-5">
          <div className="pb-3.5">
            <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
              Head-to-Head Rivals
            </h2>
          </div>
          <div className="border-t-2 border-black divide-y divide-divider">
            {rivals.toughest && (
              <RivalCard label="Toughest Opponent" rival={rivals.toughest} tone="tough" />
            )}
            {rivals.favorite && (
              <RivalCard label="Favorite Matchup" rival={rivals.favorite} tone="fav" />
            )}
          </div>
        </section>
      )}

      {!hasAnyPartners && !hasRivals && (
        <section className="rounded-2xl border-2 border-dashed border-black bg-surface p-6 text-center space-y-1">
          <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
            No partner history yet
          </h2>
          <p className="text-xs font-bold text-neutral-600">
            Play doubles with registered players to unlock partner &amp; rival stats.
          </p>
        </section>
      )}
    </div>
  );
}

export function ActivityCadenceCard({ cadence }: { readonly cadence: ActivityCadenceInsight }) {
  const hasFormatSplit = cadence.regular.sessions > 0 || cadence.openPlay.sessions > 0;

  return (
    <section
      aria-label="Play cadence"
      data-testid="profile-activity-cadence"
      className="rounded-2xl border-2 border-black bg-surface overflow-hidden"
    >
      <div className="grid grid-cols-3 divide-x-2 divide-black/15 text-center">
        <div className="min-w-0 py-3.5 px-1">
          <div className="font-display text-2xl sm:text-3xl font-black text-black leading-none">
            {cadence.sessionsThisMonth}
          </div>
          <div className="text-xs font-bold text-neutral-600 mt-1">This Month</div>
        </div>
        <div className="min-w-0 py-3.5 px-1">
          <div className="font-display text-2xl sm:text-3xl font-black text-black leading-none">
            {cadence.activeWeekStreak}w
          </div>
          <div className="text-xs font-bold text-neutral-600 mt-1">Week Streak</div>
        </div>
        <div className="min-w-0 py-3.5 px-1">
          <div className="font-display text-2xl sm:text-3xl font-black text-black leading-none">
            {cadence.avgGamesPerSession !== null ? cadence.avgGamesPerSession : "—"}
          </div>
          <div className="text-xs font-bold text-neutral-600 mt-1">Games / Session</div>
        </div>
      </div>

      {hasFormatSplit && (
        <div className="border-t-2 border-black/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono font-bold text-neutral-700">
          <span>
            Regular: {cadence.regular.sessions}
            {cadence.regular.winRate !== null ? ` (${cadence.regular.winRate}% W)` : ""}
          </span>
          <span>
            Open Play: {cadence.openPlay.sessions}
            {cadence.openPlay.winRate !== null ? ` (${cadence.openPlay.winRate}% W)` : ""}
          </span>
        </div>
      )}
    </section>
  );
}
