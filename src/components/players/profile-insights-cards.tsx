import Link from "next/link";
import { ChevronRightIcon } from "@/components/ui/icons";
import { formatSynergyPercent, toSynergyPercent } from "@/lib/synergy/display";
import type {
  ActivityCadenceInsight,
  GameBreakdownInsight,
  PartnerInsight,
  RatingMilestonesInsight,
  RecentFormInsight,
  RivalInsight,
} from "@/lib/players/profile-insights";

function formatSignedNumber(value: number, decimals: number): string {
  const fixed = Math.abs(value).toFixed(decimals);
  if (value > 0) return `+${fixed}`;
  if (value < 0) return `-${fixed}`;
  return fixed;
}

export function RecentFormCard({ form }: { readonly form: RecentFormInsight }) {
  if (form.results.length === 0 && form.ratingDelta30dDupr === null) {
    return null;
  }

  return (
    <section
      aria-label="Recent form"
      data-testid="profile-recent-form"
      className="rounded-2xl border-2 border-black bg-surface p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg sm:text-xl font-black uppercase text-black leading-none">
          Recent Form
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          {form.currentStreak && (
            <span
              className={`rounded-full border-2 border-black px-2.5 py-0.5 font-mono text-xs font-black uppercase ${
                form.currentStreak.type === "W"
                  ? "bg-accent text-black"
                  : "bg-neutral-200 text-neutral-800"
              }`}
            >
              {form.currentStreak.count}
              {form.currentStreak.type} Streak
            </span>
          )}
          {form.ratingDelta30dDupr !== null && (
            <span className="rounded-full border-2 border-black bg-white px-2.5 py-0.5 font-mono text-xs font-black text-black">
              30d {formatSignedNumber(form.ratingDelta30dDupr, 3)}
            </span>
          )}
        </div>
      </div>

      {form.results.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap" aria-label={`Last ${form.results.length} games`}>
          {form.results.map((result, idx) => (
            <span
              key={idx}
              className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border-2 border-black font-mono text-xs font-black ${
                result === "W"
                  ? "bg-accent text-black"
                  : "bg-white text-neutral-600"
              }`}
            >
              {result}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

export function GameBreakdownCard({
  breakdown,
  milestones,
  longestWinStreak,
}: {
  readonly breakdown: GameBreakdownInsight;
  readonly milestones: RatingMilestonesInsight;
  readonly longestWinStreak: number;
}) {
  const clutchTotal = breakdown.clutchWins + breakdown.clutchLosses;
  const hasMilestones = milestones.peakDupr !== null || milestones.bestSessionGainDupr !== null;

  return (
    <section
      aria-label="Game breakdown"
      data-testid="profile-game-breakdown"
      className="rounded-2xl border-2 border-black bg-surface p-5 space-y-4"
    >
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
          Game Breakdown
        </h2>
        <span className="text-xs font-mono font-bold text-neutral-600">
          {breakdown.totalMatches} {breakdown.totalMatches === 1 ? "game" : "games"} this year
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border-2 border-black bg-white p-3">
          <p className="text-xs font-bold text-neutral-600">Clutch (≤2 pts)</p>
          <p className="mt-1 font-display text-2xl font-black text-black leading-none">
            {breakdown.clutchWinRate !== null ? `${breakdown.clutchWinRate}%` : "—"}
          </p>
          <p className="mt-1 font-mono text-xs font-bold text-neutral-600">
            {clutchTotal > 0 ? `${breakdown.clutchWins}W–${breakdown.clutchLosses}L` : "No close games"}
          </p>
        </div>

        <div className="rounded-xl border-2 border-black bg-white p-3">
          <p className="text-xs font-bold text-neutral-600">Avg Point Diff</p>
          <p className="mt-1 font-display text-2xl font-black text-black leading-none">
            {breakdown.avgPointDiff !== null
              ? formatSignedNumber(breakdown.avgPointDiff, 1)
              : "—"}
          </p>
          <p className="mt-1 font-mono text-xs font-bold text-neutral-600">pts / game</p>
        </div>

        <div className="rounded-xl border-2 border-black bg-white p-3">
          <p className="text-xs font-bold text-neutral-600">Pickles (11–0)</p>
          <p className="mt-1 font-display text-2xl font-black text-black leading-none">
            {breakdown.picklesDealt}
          </p>
          <p className="mt-1 font-mono text-xs font-bold text-neutral-600">
            {breakdown.picklesReceived} received
          </p>
        </div>

        <div className="rounded-xl border-2 border-black bg-white p-3">
          <p className="text-xs font-bold text-neutral-600">Best Win Streak</p>
          <p className="mt-1 font-display text-2xl font-black text-black leading-none">
            {longestWinStreak > 0 ? `${longestWinStreak}W` : "—"}
          </p>
          <p className="mt-1 font-mono text-xs font-bold text-neutral-600">
            {breakdown.mostGamesInDay > 0 ? `${breakdown.mostGamesInDay} max/day` : "No games yet"}
          </p>
        </div>
      </div>

      {hasMilestones && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          {milestones.peakDupr !== null && (
            <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-black bg-accent-soft px-3.5 py-2.5">
              <span className="text-xs font-bold text-neutral-800">All-Time Peak Rating</span>
              <span className="font-mono text-sm font-black text-black">
                {milestones.peakDupr.toFixed(3)}
              </span>
            </div>
          )}
          {milestones.bestSessionGainDupr !== null && (
            <div className="flex items-center justify-between gap-2 rounded-xl border-2 border-black bg-white px-3.5 py-2.5">
              <span className="text-xs font-bold text-neutral-700">Best Session Gain</span>
              <span className="font-mono text-sm font-black text-black">
                +{milestones.bestSessionGainDupr.toFixed(3)}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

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
      className="group flex items-center justify-between gap-3 rounded-xl border-2 border-black bg-white px-3.5 py-2.5 shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow] cursor-pointer"
    >
      <div className="min-w-0">
        <p className="font-bold text-sm text-black truncate">{partner.name}</p>
        <p className="font-mono text-xs font-bold text-neutral-600 truncate">
          @{partner.username} · {partner.matchesPlayed}{" "}
          {partner.matchesPlayed === 1 ? "game" : "games"} · {partner.winRate}% W
        </p>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {showSynergy && synergyPercent !== null && (
          <span
            className={`rounded-full border-2 border-black px-2.5 py-0.5 font-mono text-xs font-black ${
              synergyPercent > 0
                ? "bg-emerald-100 text-emerald-950"
                : synergyPercent < 0
                  ? "bg-rose-100 text-rose-950"
                  : "bg-neutral-100 text-black"
            }`}
          >
            {formatSynergyPercent(synergyPercent)}
          </span>
        )}
        <ChevronRightIcon className="h-4 w-4 stroke-[2.5] text-neutral-600 group-hover:text-black" />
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
      className="group flex items-center justify-between gap-3 rounded-xl border-2 border-black bg-white p-3.5 shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow] cursor-pointer"
    >
      <div className="min-w-0">
        <p className="text-xs font-bold text-neutral-600">{label}</p>
        <p className="mt-0.5 font-display text-lg font-black text-black truncate">
          {rival.name}
        </p>
        <p className="font-mono text-xs font-bold text-neutral-600 truncate">@{rival.username}</p>
      </div>
      <div className="text-right shrink-0">
        <span
          className={`inline-block rounded-full border-2 border-black px-2.5 py-0.5 font-mono text-xs font-black ${
            tone === "fav" ? "bg-accent text-black" : "bg-warning text-black"
          }`}
        >
          {rival.wins}W–{rival.losses}L
        </span>
        <p className="mt-1 font-mono text-xs font-bold text-neutral-600">{rival.winRate}% W</p>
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
        <section className="rounded-2xl border-2 border-black bg-surface p-5 space-y-3">
          <h2 className="font-display text-xl font-black uppercase text-black leading-none">
            Top Chemistry Partners
          </h2>
          <div className="space-y-2.5">
            {topChemistryPartners.map((partner) => (
              <PartnerListRow key={partner.accountId} partner={partner} showSynergy={true} />
            ))}
          </div>
        </section>
      )}

      {mostPlayedPartners.length > 0 && (
        <section className="rounded-2xl border-2 border-black bg-surface p-5 space-y-3">
          <h2 className="font-display text-xl font-black uppercase text-black leading-none">
            Most Played With
          </h2>
          <div className="space-y-2.5">
            {mostPlayedPartners.map((partner) => (
              <PartnerListRow key={partner.accountId} partner={partner} showSynergy={false} />
            ))}
          </div>
        </section>
      )}

      {hasRivals && (
        <section className="rounded-2xl border-2 border-black bg-surface p-5 space-y-3">
          <h2 className="font-display text-xl font-black uppercase text-black leading-none">
            Head-to-Head Rivals
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
          <h2 className="font-display text-lg font-black uppercase text-black">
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
