import type { RecentGameResult } from "@/lib/players/stats-dashboard";

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

function formatShortUtcDate(date: Date): string {
  return `${SHORT_MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
}

export function RecentResultsCard({
  games,
}: {
  readonly games: readonly RecentGameResult[];
}) {
  const wins = games.filter((g) => g.won).length;
  const losses = games.length - wins;

  return (
    <section
      aria-label="Recent results"
      data-testid="recent-results-card"
      className="rounded-2xl border-2 border-black bg-surface p-5"
    >
      <div className="flex items-center justify-between gap-2 pb-3.5">
        <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
          Recent Results
        </h2>
        {games.length > 0 && (
          <p className="font-mono text-xs font-bold text-neutral-600">
            Last {games.length} · {wins}W–{losses}L
          </p>
        )}
      </div>

      <div className="border-t-2 border-black">
        {games.length === 0 ? (
          <p className="py-6 text-center text-sm font-bold text-neutral-600">
            No recent games yet.
          </p>
        ) : (
          <ul className="grid grid-cols-1 lg:grid-cols-2 lg:gap-x-8">
            {games.map((game) => {
              const opponentText =
                game.opponents.length > 0
                  ? `vs. ${game.opponents.join(" & ")}`
                  : "Opponents unavailable";
              const metaParts = [
                game.partner ? `w/ ${game.partner}` : null,
                formatShortUtcDate(game.completedAt),
              ].filter(Boolean);

              return (
                <li
                  key={game.matchId}
                  className="flex items-center justify-between gap-3 py-3 border-b border-divider last:border-b-0 lg:[&:nth-last-child(2):nth-child(odd)]:border-b-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-label={game.won ? "Win" : "Loss"}
                      className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md border text-[11px] font-black leading-none ${
                        game.won
                          ? "border-black bg-accent text-black"
                          : "border-black/30 bg-white text-neutral-700"
                      }`}
                    >
                      {game.won ? "W" : "L"}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-black leading-tight">
                        {opponentText}
                      </p>
                      <p className="truncate font-mono text-[11px] font-semibold text-neutral-600 leading-tight mt-0.5">
                        {metaParts.join(" · ")}
                      </p>
                    </div>
                  </div>

                  <p className="shrink-0 font-mono text-sm font-black text-black tabular-nums">
                    {game.ownScore}–{game.oppScore}
                  </p>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
