import React from "react";
import Link from "next/link";
import type { CourtPollDetails } from "@/lib/polls/types";
import { hasAccountVotedInPoll } from "@/lib/polls/active";
import { PollTimeDate } from "./poll-time-date";

export function GroupActivePollBanner({
  groupId,
  polls,
  viewerAccountId,
}: {
  groupId: string;
  polls: readonly CourtPollDetails[];
  viewerAccountId?: string | null;
}) {
  if (polls.length === 0) return null;

  return (
    <div data-testid="group-active-poll-banner" className="space-y-2.5">
      {polls.map((item) => {
        const isOpenSignup = item.poll.pollType === "open_signup";
        const confirmedOption = item.poll.confirmedOptionId
          ? item.options.find((opt) => opt.id === item.poll.confirmedOptionId)
          : null;
        const isConfirmed = item.poll.status === "confirmed";
        const isOpen = item.poll.status === "published" && item.isVotingOpen;
        const viewerVoted = hasAccountVotedInPoll(item, viewerAccountId);
        const ctaLabel = isOpen && !viewerVoted ? (isOpenSignup ? "Join →" : "Vote →") : "View →";
        const bgClass = isConfirmed
          ? "bg-[#DCFCE7]"
          : isOpen
            ? "bg-[#FEF9C3]"
            : "bg-[#FFFDF7]";
        const statusText = isOpenSignup
          ? isOpen
            ? viewerVoted
              ? "Signed up · Open signup"
              : `Open signup · ${item.options.length} ${item.options.length === 1 ? "slot" : "slots"}`
            : "Open signup"
          : isConfirmed
            ? `Confirmed: ${confirmedOption?.courtName ?? "Venue set"}`
            : isOpen
              ? viewerVoted
                ? "Voted · Open for voting"
                : "Open for voting"
              : "Voting closed · Awaiting venue";

        return (
          <Link
            key={item.poll.id}
            href={`/g/${groupId}/polls/${item.poll.id}`}
            data-testid={`active-poll-card-${item.poll.id}`}
            className={`block ${bgClass} border-2 border-black rounded-2xl px-4 py-3.5 text-black shadow-[3px_3px_0px_0px_#000] hover:-translate-x-0.5 hover:-translate-y-0.5 transition-all`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="font-display text-lg font-black uppercase tracking-tight text-black leading-none truncate">
                  {item.poll.title || (isOpenSignup ? "Open Signup" : "Court Poll")}
                </p>
                <p className="mt-1 text-xs font-bold text-neutral-700 truncate">
                  {statusText} · {item.totalResponded}/{item.audience.length} {isOpenSignup ? "responded" : "voted"}
                </p>
              </div>
              <span className="inline-flex items-center justify-center shrink-0 h-9 px-3.5 rounded-xl bg-black text-white text-sm font-bold whitespace-nowrap">
                {ctaLabel}
              </span>
            </div>

            <div className="mt-2.5 pt-2 border-t border-black/15 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
              <p className="font-bold text-neutral-700">
                <span className="uppercase tracking-wide text-[10px] font-black text-neutral-600 mr-1">
                  {isOpenSignup ? "Starts" : "Play"}
                </span>
                <PollTimeDate
                  date={item.poll.playAt}
                  timeClassName="text-sm font-black text-black tabular-nums"
                  dateClassName="text-xs font-semibold text-neutral-600"
                />
              </p>
              {!isOpenSignup && !isConfirmed && (
                <p className="font-bold text-neutral-700">
                  <span className="uppercase tracking-wide text-[10px] font-black text-neutral-600 mr-1">
                    {isOpen ? "Vote by" : "Closed"}
                  </span>
                  <PollTimeDate
                    date={item.poll.votingDeadline}
                    timeClassName="text-sm font-black text-black tabular-nums"
                    dateClassName="text-xs font-semibold text-neutral-600"
                  />
                </p>
              )}
            </div>
          </Link>
        );
      })}
    </div>
  );
}
