import React from "react";
import Link from "next/link";
import type { CourtPollDetails } from "@/lib/polls/types";
import { PollTimeDate } from "./poll-time-date";
import { PushAlertsControl } from "./push-alerts-control";

export function GroupPollsCard({
  groupId,
  polls,
  isOrganizer,
  canEnableAlerts = false,
}: {
  groupId: string;
  polls: readonly CourtPollDetails[];
  isOrganizer: boolean;
  canEnableAlerts?: boolean;
}) {
  return (
    <section
      data-testid="group-polls-card"
      className="bg-[#FFFDF7] border-[3px] border-black rounded-2xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-display text-xl font-black uppercase text-black">Court Polls</h2>
        {isOrganizer && (
          <Link
            href={`/g/${groupId}/polls/new`}
            data-testid="create-court-poll-link"
            className="px-3 py-1.5 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all"
          >
            + New Poll
          </Link>
        )}
      </div>

      {polls.length === 0 ? (
        <p className="text-sm font-bold text-neutral-700">
          {isOrganizer
            ? "Create a court poll before your next session so players can vote on where to play."
            : "No court polls yet. When a host posts one, you can vote here."}
        </p>
      ) : (
        <div className="space-y-2.5">
          {polls.map((item) => {
            const confirmedOption = item.poll.confirmedOptionId
              ? item.options.find((opt) => opt.id === item.poll.confirmedOptionId)
              : null;
            const statusLabel =
              item.poll.status === "confirmed"
                ? `Confirmed: ${confirmedOption?.courtName ?? "Venue set"}`
                : item.poll.status === "draft"
                  ? "Draft"
                  : item.isVotingOpen
                    ? "Open for voting"
                    : "Voting closed";
            return (
              <Link
                key={item.poll.id}
                href={`/g/${groupId}/polls/${item.poll.id}`}
                className="block rounded-xl border-2 border-black bg-white p-3.5 hover:bg-[#fef9c3] shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-black text-black truncate">
                      {item.poll.title || "Court Poll"}
                    </p>
                  </div>
                  <span className="shrink-0 text-xs font-black text-black">
                    {item.totalResponded}/{item.audience.length} voted
                  </span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-xs">
                  <p className="font-bold text-neutral-700">
                    <span className="uppercase tracking-wide text-[10px] font-black text-neutral-500 mr-1">
                      Play
                    </span>
                    <PollTimeDate
                      date={item.poll.playAt}
                      timeClassName="text-sm font-black text-black tabular-nums"
                      dateClassName="text-xs font-semibold text-neutral-500"
                    />
                  </p>
                  {item.poll.status !== "confirmed" && (
                    <p className="font-bold text-neutral-700">
                      <span className="uppercase tracking-wide text-[10px] font-black text-neutral-500 mr-1">
                        {item.isVotingOpen || item.poll.status === "draft" ? "Vote by" : "Closed"}
                      </span>
                      <PollTimeDate
                        date={item.poll.votingDeadline}
                        timeClassName="text-sm font-black text-black tabular-nums"
                        dateClassName="text-xs font-semibold text-neutral-500"
                      />
                    </p>
                  )}
                </div>
                <p className="mt-1.5 text-xs font-bold text-neutral-600">{statusLabel}</p>
              </Link>
            );
          })}
        </div>
      )}

      {canEnableAlerts && <PushAlertsControl compact />}
    </section>
  );
}
