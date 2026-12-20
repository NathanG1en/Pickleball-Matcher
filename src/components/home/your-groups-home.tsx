import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/icons";
import { IntentPrefetchLink } from "@/components/ui/intent-prefetch-link";

export interface HomeGroupSummary {
  readonly id: string;
  readonly name: string;
  readonly liveSession: {
    readonly id: string;
    readonly roundNumber: number;
    readonly type: "regular" | "open_play";
  } | null;
}

function liveLabel(live: NonNullable<HomeGroupSummary["liveSession"]>): string {
  if (live.type === "open_play") return "Open play running";
  return live.roundNumber > 0 ? `Round ${live.roundNumber} in play` : "Lineup being set";
}

/** Live sessions first in one compact grouped banner, one tap from the court; then every group the viewer belongs to. */
export function LiveSessionsHome({ groups }: { groups: readonly HomeGroupSummary[] }) {
  const live = groups.filter((group) => group.liveSession);
  if (live.length === 0) return null;
  return (
    <section
      aria-label={`Live now (${live.length})`}
      className="rounded-2xl border-[1.5px] border-black bg-white overflow-hidden text-left"
    >
      <div className="flex items-center gap-2 px-3.5 py-2 border-b border-neutral-200 bg-[#FFFDF7]">
        <span aria-hidden="true" className="relative flex h-2.5 w-2.5 shrink-0">
          <span className="absolute inline-flex h-full w-full rounded-full bg-[#ccff00] opacity-80 motion-safe:animate-ping" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-[#ccff00] border border-black" />
        </span>
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-600">
          LIVE NOW ({live.length})
        </span>
      </div>
      <ul className="divide-y divide-neutral-200">
        {live.map((group) => (
          <li key={group.id}>
            <Link
              href={`/g/${group.id}/sessions/${group.liveSession!.id}`}
              prefetch={true}
              data-testid="home-live-session"
              className="group flex min-h-12 items-center justify-between gap-3 px-3.5 py-2.5 bg-white hover:bg-neutral-50 active:bg-neutral-100 transition-colors"
            >
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg sm:text-xl font-black leading-tight text-black break-words">
                  {group.name}
                </p>
                <p className="text-xs font-medium text-neutral-600 mt-0.5 leading-snug">
                  {liveLabel(group.liveSession!)}
                </p>
              </div>
              <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-black px-2.5 py-1.5 text-xs font-bold text-[#ccff00] group-hover:bg-neutral-800 transition-colors">
                <span>Court</span>
                <ArrowRightIcon className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}


export function YourGroupsHome({ groups }: { groups: readonly HomeGroupSummary[] }) {
  if (groups.length === 0) return null;
  return (
    <section aria-labelledby="your-groups-heading" className="rounded-2xl border-2 border-black bg-[#FFFDF7] p-5 text-left">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 id="your-groups-heading" className="font-subtitle text-sm sm:text-base font-extrabold text-black">
          Your groups
        </h2>
        <span className="text-xs font-bold text-neutral-600">
          {groups.length} {groups.length === 1 ? "group" : "groups"}
        </span>
      </div>
      <ul className="space-y-2.5">
        {groups.map((group) => (
          <li key={group.id}>
            <IntentPrefetchLink
              href={`/g/${group.id}`}
              className="group flex min-h-12 items-center justify-between gap-3 rounded-xl border-2 border-black bg-white px-4 py-3 hover:bg-neutral-50 shadow-[2px_2px_0px_0px_#000] hover:shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity]"
            >
              <span className="min-w-0 flex-1 font-display text-lg font-black leading-tight text-balance text-black break-words">{group.name}</span>
              <span className="inline-flex shrink-0 items-center justify-center rounded-xl border-2 border-black bg-[#fde047] group-hover:bg-[#facc15] px-3 py-1.5 text-xs sm:text-sm font-bold leading-tight text-black shadow-[2.5px_2.5px_0px_0px_#000] group-hover:-translate-y-0.5 group-active:translate-x-0.5 group-active:translate-y-0.5 group-active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity]">Open →</span>
            </IntentPrefetchLink>
          </li>
        ))}
      </ul>
    </section>
  );
}

