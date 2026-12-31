import Link from "next/link";
import { ChevronRightIcon } from "@/components/ui/icons";
import type {
  PartnerInsight,
  RivalInsight,
} from "@/lib/players/profile-insights";

function PartnerListRow({
  partner,
}: {
  readonly partner: PartnerInsight;
}) {
  return (
    <Link
      href={`/players/${encodeURIComponent(partner.username)}`}
      className="group flex items-center justify-between gap-3 py-3.5 first:pt-2 last:pb-1 hover:opacity-80 transition-opacity cursor-pointer"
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
      <div className="flex items-center gap-2.5 shrink-0">
        <ChevronRightIcon className="h-4 w-4 stroke-[2.5] text-neutral-700 group-hover:text-black group-hover:translate-x-0.5 transition-transform" />
      </div>
    </Link>
  );
}

function RivalCard({
  label,
  rival,
}: {
  readonly label: string;
  readonly rival: RivalInsight;
}) {
  return (
    <Link
      href={`/players/${encodeURIComponent(rival.username)}`}
      className="group flex items-center justify-between gap-3 py-3.5 first:pt-2 last:pb-1 hover:opacity-80 transition-opacity cursor-pointer"
    >
      <div className="min-w-0">
        <p className="text-xs font-bold text-neutral-600">{label}</p>
        <p className="mt-0.5 font-extrabold text-base text-black truncate group-hover:underline">
          {rival.name}
        </p>
        <p className="font-mono text-xs font-semibold text-neutral-600 truncate">@{rival.username}</p>
      </div>
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="text-right">
          <span className="inline-block rounded-full border-2 border-black bg-warning px-3 py-0.5 font-mono text-xs font-black text-black">
            {rival.wins}W–{rival.losses}L
          </span>
          <p className="mt-1 font-mono text-xs font-semibold text-neutral-600">{rival.winRate}% W</p>
        </div>
        <ChevronRightIcon className="h-4 w-4 stroke-[2.5] text-neutral-700 group-hover:text-black group-hover:translate-x-0.5 transition-transform" />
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
  const hasBothPartnerLists = topChemistryPartners.length > 0 && mostPlayedPartners.length > 0;
  const hasAnyPartners = topChemistryPartners.length > 0 || mostPlayedPartners.length > 0;
  const hasBothRivals = Boolean(rivals.toughest && rivals.favorite);
  const hasRivals = Boolean(rivals.toughest || rivals.favorite);

  return (
    <div
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start"
      data-testid="profile-partners-insights"
    >
      {hasRivals && (
        <section className="rounded-2xl border-2 border-black bg-surface p-5 space-y-2 lg:col-span-12">
          <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
            Head-to-Head Rivals
          </h2>
          <div
            className={
              hasBothRivals
                ? "grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-divider"
                : "divide-y divide-divider"
            }
          >
            {rivals.toughest && (
              <div className={hasBothRivals ? "lg:pr-6" : undefined}>
                <RivalCard label="Toughest Opponent" rival={rivals.toughest} />
              </div>
            )}
            {rivals.favorite && (
              <div className={hasBothRivals ? "lg:pl-6" : undefined}>
                <RivalCard label="Best Matchup" rival={rivals.favorite} />
              </div>
            )}
          </div>
        </section>
      )}

      {topChemistryPartners.length > 0 && (
        <section
          className={`rounded-2xl border-2 border-black bg-surface p-5 space-y-2 ${
            hasBothPartnerLists ? "lg:col-span-6" : "lg:col-span-12"
          }`}
        >
          <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
            Top Partners
          </h2>
          <div className="divide-y divide-divider">
            {topChemistryPartners.map((partner) => (
              <PartnerListRow key={partner.accountId} partner={partner} />
            ))}
          </div>
        </section>
      )}

      {mostPlayedPartners.length > 0 && (
        <section
          className={`rounded-2xl border-2 border-black bg-surface p-5 space-y-2 ${
            hasBothPartnerLists ? "lg:col-span-6" : "lg:col-span-12"
          }`}
        >
          <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
            Most Played With
          </h2>
          <div className="divide-y divide-divider">
            {mostPlayedPartners.map((partner) => (
              <PartnerListRow key={partner.accountId} partner={partner} />
            ))}
          </div>
        </section>
      )}

      {!hasAnyPartners && !hasRivals && (
        <section className="rounded-2xl border-2 border-dashed border-black bg-surface p-6 text-center space-y-1 lg:col-span-12">
          <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
            No matchup history yet
          </h2>
          <p className="text-xs font-bold text-neutral-600">
            Play doubles with registered players to unlock partner &amp; rival stats.
          </p>
        </section>
      )}
    </div>
  );
}
