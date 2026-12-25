import React from "react";
import Link from "next/link";
import type { CourtPollDetails } from "@/lib/polls/types";
import { PollTimeDate } from "./poll-time-date";
import { NewPollTrigger } from "./new-poll-trigger";
import { RaisedPaddlesScene } from "@/components/moments/scenes";
import { GroupNotificationsTrigger } from "./group-notifications-trigger";

export function GroupPollsCard({
  groupId,
  groupName,
  polls,
  isOrganizer,
  canCreatePoll = isOrganizer,
}: {
  groupId: string;
  groupName?: string;
  polls: readonly CourtPollDetails[];
  isOrganizer: boolean;
  canCreatePoll?: boolean;
}) {
  return (
    <section
      data-testid="group-polls-card"
      className="bg-surface border-2 border-black rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black">
          {polls.length > 0 ? `Polls (${polls.length})` : "Polls"}
        </h2>
        {canCreatePoll && (
          <div className="flex items-center gap-2 shrink-0">
            <GroupNotificationsTrigger groupId={groupId} groupName={groupName} />
            <NewPollTrigger groupId={groupId} isOrganizer={isOrganizer} />
          </div>
        )}
      </div>

      {polls.length === 0 ? (
        <div className="space-y-2 text-center">
          <RaisedPaddlesScene />
          <p className="text-sm font-bold text-neutral-700">
            {isOrganizer
              ? "Create a court poll or open signup before your next session."
              : canCreatePoll
                ? "No polls yet. Start an open signup to post a court & time others can join."
                : "No court polls yet. When someone posts one, you can respond here."}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {polls.map((item) => {
            const isOpenSignup = item.poll.pollType === "open_signup";
            const confirmedOption = item.poll.confirmedOptionId
              ? item.options.find((opt) => opt.id === item.poll.confirmedOptionId)
              : null;

            const badge =
              item.poll.status === "draft"
                ? { label: "Draft", className: "bg-roster-card text-black" }
                : item.poll.status === "confirmed"
                  ? { label: "Confirmed", className: "bg-green-200 text-black" }
                  : item.isVotingOpen
                    ? isOpenSignup
                      ? { label: "Open Signup", className: "bg-sky-200 text-black" }
                      : { label: "Live Poll", className: "bg-accent text-black" }
                    : { label: "Closed", className: "bg-neutral-200 text-neutral-800" };

            const maxVotes = item.options.reduce((max, opt) => Math.max(max, opt.voteCount), 0);
            const denom = Math.max(item.totalResponded, 1);

            return (
              <Link
                key={item.poll.id}
                href={`/g/${groupId}/polls/${item.poll.id}`}
                className="block rounded-2xl border-2 border-black bg-surface hover:bg-yellow-50 p-4 space-y-3 shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity]"
              >
                {/* Row 1: Status pill + deadline/confirmed summary */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`inline-flex items-center rounded-full border-2 border-black px-2.5 py-0.5 text-[11px] font-black uppercase tracking-wide ${badge.className}`}
                  >
                    {badge.label}
                  </span>

                  <span className="text-xs font-bold text-neutral-600">
                    {item.poll.status === "confirmed" ? (
                      <span className="text-black font-black">
                        {confirmedOption?.courtName ?? "Venue set"}
                      </span>
                    ) : isOpenSignup ? (
                      <>
                        {item.options.length} {item.options.length === 1 ? "slot" : "slots"}
                      </>
                    ) : item.isVotingOpen || item.poll.status === "draft" ? (
                      <>
                        Ends{" "}
                        <PollTimeDate
                          date={item.poll.votingDeadline}
                          format="date-comma-time"
                          className="tabular-nums"
                        />
                      </>
                    ) : (
                      "Voting closed"
                    )}
                  </span>
                </div>

                {/* Row 2: Title + play time + response count */}
                <div className="space-y-0.5">
                  <p className="text-base font-black text-black leading-snug">
                    {item.poll.title ? (
                      <>
                        <span>{item.poll.title}</span>
                        <span className="mx-1.5 text-neutral-500">·</span>
                      </>
                    ) : null}
                    <PollTimeDate
                      date={item.poll.playAt}
                      format="date-comma-time"
                      className="tabular-nums"
                    />
                  </p>
                  <p className="text-xs font-semibold text-neutral-600">
                    {item.totalResponded} of {item.audience.length} invited players have{" "}
                    {isOpenSignup ? "responded" : "voted"}
                  </p>
                </div>

                {/* Row 3: Per-court vote/signup progress bars */}
                {item.options.length > 0 && (
                  <div className="space-y-2.5 pt-1">
                    {item.options.map((opt) => {
                      const pct =
                        item.totalResponded > 0
                          ? Math.min(100, Math.round((opt.voteCount / denom) * 100))
                          : 0;
                      const isHighlighted =
                        item.poll.confirmedOptionId === opt.id ||
                        (!item.poll.confirmedOptionId && maxVotes > 0 && opt.voteCount === maxVotes);

                      return (
                        <div key={opt.id} className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2 text-sm">
                            <span className="font-bold text-black truncate">
                              {opt.courtName}
                              {(isOpenSignup || opt.playAt) && (
                                <span className="ml-1.5 text-xs font-semibold text-neutral-500">
                                  <PollTimeDate
                                    date={opt.playAt ?? item.poll.playAt}
                                    format="date-comma-time"
                                    className="tabular-nums"
                                  />
                                </span>
                              )}
                            </span>
                            <span className="shrink-0 font-mono text-xs font-black text-black tabular-nums">
                              {opt.voteCount}{" "}
                              {isOpenSignup ? "joined" : opt.voteCount === 1 ? "vote" : "votes"}
                            </span>
                          </div>
                          <div className="h-2.5 w-full rounded-full border-[1.5px] border-black bg-white overflow-hidden">
                            {pct > 0 && (
                              <div
                                className={`h-full rounded-full transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                                  isHighlighted ? "bg-accent" : "bg-black"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}
