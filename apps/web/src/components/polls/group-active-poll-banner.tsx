import React from "react";
import Link from "next/link";
import { RellyMascot } from "@/components/ui/relly-mascot";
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

  const firstUnvotedOpenPollId =
    polls.find(
      (item) =>
        item.poll.status === "published" &&
        item.isVotingOpen &&
        !hasAccountVotedInPoll(item, viewerAccountId),
    )?.poll.id ?? null;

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
          ? "bg-green-100"
          : isOpen
            ? "bg-yellow-100"
            : "bg-surface";

        const subtitleParts: string[] = [];
        if (isOpenSignup) {
          subtitleParts.push(
            `${item.options.length} ${item.options.length === 1 ? "slot" : "slots"}`,
          );
          subtitleParts.push(`${item.totalResponded}/${item.audience.length} responded`);
          if (viewerVoted) subtitleParts.push("Signed up");
        } else if (isConfirmed) {
          subtitleParts.push(`Confirmed: ${confirmedOption?.courtName ?? "Venue set"}`);
          subtitleParts.push(`${item.totalResponded}/${item.audience.length} voted`);
        } else if (isOpen) {
          subtitleParts.push(`${item.totalResponded}/${item.audience.length} voted`);
          if (viewerVoted) subtitleParts.push("Voted");
        } else {
          subtitleParts.push("Voting closed");
          subtitleParts.push(`${item.totalResponded}/${item.audience.length} voted`);
        }

        const showPeekingRelly = item.poll.id === firstUnvotedOpenPollId;

        return (
          <Link
            key={item.poll.id}
            href={`/g/${groupId}/polls/${item.poll.id}`}
            data-testid={`active-poll-card-${item.poll.id}`}
            className={`relative block ${bgClass} border-2 border-black rounded-2xl px-4 py-3.5 text-black shadow-[3px_3px_0px_0px_#000] hover:-translate-x-0.5 hover:-translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity]`}
          >
            {showPeekingRelly && (
              <RellyMascot
                pose="peek"
                size="sm"
                className="absolute -top-[64px] right-4 z-10"
              />
            )}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-base sm:text-lg font-black text-black leading-snug truncate">
                  {item.poll.title ? (
                    <>
                      <span>{item.poll.title}</span>
                      <span className="mx-1.5 text-black/40">·</span>
                    </>
                  ) : null}
                  <PollTimeDate
                    date={item.poll.playAt}
                    format="date-comma-time"
                    className="tabular-nums"
                  />
                </p>
                <p className="mt-0.5 text-xs font-bold text-neutral-700 truncate">
                  {subtitleParts.join(" · ")}
                </p>
              </div>
              <span className="inline-flex items-center justify-center shrink-0 h-9 px-3.5 rounded-xl bg-black text-white text-sm font-bold whitespace-nowrap">
                {ctaLabel}
              </span>
            </div>

            {!isOpenSignup && !isConfirmed && isOpen && (
              <p className="mt-2.5 pt-2 border-t border-black/15 text-xs font-bold text-neutral-700">
                Poll ends{" "}
                <PollTimeDate
                  date={item.poll.votingDeadline}
                  format="date-comma-time"
                  className="font-black text-black tabular-nums"
                />
              </p>
            )}
          </Link>
        );
      })}
    </div>
  );
}
