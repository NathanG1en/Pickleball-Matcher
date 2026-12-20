import Link from "next/link";
import { ArrowRightIcon } from "@/components/ui/icons";
import { PollTimeDate } from "@/components/polls/poll-time-date";

export interface HomeCourtPollSummary {
  readonly pollId: string;
  readonly groupId: string;
  readonly groupName: string;
  readonly pollType: "vote" | "open_signup";
  readonly title: string | null;
  readonly status: "published" | "confirmed";
  readonly isVotingOpen: boolean;
  readonly viewerVoted: boolean;
  readonly confirmedCourtName: string | null;
  readonly slotCount: number;
  readonly playAtIso: string;
  readonly votingDeadlineIso: string;
  readonly totalResponded: number;
  readonly audienceCount: number;
}

/** Active court polls that the viewer can currently vote in across their groups, one tap away from the Home screen. */
export function HomeCourtPolls({ polls }: { polls: readonly HomeCourtPollSummary[] }) {
  if (polls.length === 0) return null;

  return (
    <section
      aria-label={`Court polls (${polls.length})`}
      data-testid="home-court-polls"
      className="rounded-2xl border-2 border-black bg-surface overflow-hidden text-left"
    >
      <div className="flex items-center gap-2 px-3.5 py-2 border-b border-neutral-200 bg-surface">
        <span
          aria-hidden="true"
          className="inline-flex h-2.5 w-2.5 shrink-0 rounded-full bg-warning border border-black"
        />
        <span className="text-[11px] font-extrabold uppercase tracking-wider text-neutral-600">
          COURT POLLS ({polls.length})
        </span>
      </div>
      <ul className="divide-y divide-neutral-200">
        {polls.map((poll) => {
          const isOpenSignup = poll.pollType === "open_signup";
          const isConfirmed = poll.status === "confirmed";
          const isOpen = poll.status === "published" && poll.isVotingOpen;
          const ctaLabel = isOpen && !poll.viewerVoted ? (isOpenSignup ? "Join" : "Vote") : "View";

          return (
            <li key={poll.pollId}>
              <Link
                href={`/g/${poll.groupId}/polls/${poll.pollId}`}
                data-testid="home-court-poll-item"
                className="group flex min-h-12 items-center justify-between gap-3 px-3.5 py-2.5 bg-white hover:bg-neutral-50 active:bg-neutral-100 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-display text-lg sm:text-xl font-black leading-tight text-black break-words">
                    {poll.groupName}
                    {poll.title ? (
                      <span className="font-sans text-xs sm:text-sm font-bold text-neutral-600 ml-1.5">
                        · {poll.title}
                      </span>
                    ) : null}
                  </p>
                  <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs">
                    <p className="font-bold text-neutral-700">
                      <span className="uppercase tracking-wide text-[10px] font-black text-neutral-500 mr-1">
                        {isOpenSignup ? "Starts" : "Play"}
                      </span>
                      <PollTimeDate
                        date={poll.playAtIso}
                        timeClassName="font-black text-black tabular-nums"
                        dateClassName="font-semibold text-neutral-500"
                      />
                    </p>
                    {isOpenSignup ? (
                      <p className="font-bold text-neutral-600">
                        Open signup · {poll.slotCount} {poll.slotCount === 1 ? "slot" : "slots"}
                      </p>
                    ) : isConfirmed ? (
                      <p className="font-bold text-emerald-800">
                        Confirmed: {poll.confirmedCourtName ?? "Venue set"}
                      </p>
                    ) : (
                      <p className="font-bold text-neutral-700">
                        <span className="uppercase tracking-wide text-[10px] font-black text-neutral-500 mr-1">
                          {isOpen ? "Vote by" : "Closed"}
                        </span>
                        <PollTimeDate
                          date={poll.votingDeadlineIso}
                          timeClassName="font-black text-black tabular-nums"
                          dateClassName="font-semibold text-neutral-500"
                        />
                      </p>
                    )}
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-black px-2.5 py-1.5 text-xs font-bold text-accent group-hover:bg-neutral-800 transition-colors">
                  <span>{ctaLabel}</span>
                  <ArrowRightIcon className="w-3.5 h-3.5 shrink-0 transition-transform group-hover:translate-x-0.5" />
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
