"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { respondPartnerTrainingRequestAction } from "@/app/actions/training";
import { formatMetricDisplay } from "@/lib/domain/training-calculator";
import type { PartnerTrainingRequest } from "@/lib/domain/types";
import { CheckIcon, XIcon } from "@/components/ui/icons";

export interface PartnerDrillRequestsCardProps {
  readonly requests: readonly PartnerTrainingRequest[];
}

export function PartnerDrillRequestsCard({ requests: initialRequests }: PartnerDrillRequestsCardProps) {
  const router = useRouter();
  const [prevInitial, setPrevInitial] = useState(initialRequests);
  const [requests, setRequests] = useState(initialRequests);
  if (initialRequests !== prevInitial) {
    setPrevInitial(initialRequests);
    setRequests(initialRequests);
  }
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  if (requests.length === 0) {
    return null;
  }

  const handleRespond = (participantId: string, decision: "accepted" | "rejected") => {
    setError(null);
    setPendingId(participantId);
    startTransition(async () => {
      const res = await respondPartnerTrainingRequestAction({ participantId, decision });
      setPendingId(null);
      if (res.ok) {
        setRequests((prev) => prev.filter((r) => r.participantId !== participantId));
        router.refresh();
      } else {
        setError(res.error);
      }
    });
  };

  return (
    <section
      data-testid="partner-drill-requests-card"
      className="bg-[#FFFDF7] border-2 border-black rounded-2xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black leading-tight">
            Partner Drill Requests
          </h2>
          <span className="px-2 py-0.5 rounded-full bg-[#ccff00] border border-black text-xs font-black leading-none">
            {requests.length}
          </span>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs font-bold text-rose-700 bg-rose-50 border border-rose-300 rounded-xl px-3 py-2">
          {error}
        </p>
      )}

      <ul className="rounded-xl border-2 border-black bg-white divide-y divide-black/15 overflow-hidden">
        {requests.map((req) => {
          const isHandling = isPending && pendingId === req.participantId;
          const dateLabel = new Date(req.recordedAt).toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          });
          const partnerScoreText = formatMetricDisplay({
            trackingFormat: req.trackingFormat,
            metricValue: req.partnerMetricValue,
            scoreUnit: req.scoreUnit,
            scorePrimary: req.partnerScorePrimary,
            scoreSecondary: req.partnerScoreSecondary,
          });
          const recorderScoreText = formatMetricDisplay({
            trackingFormat: req.trackingFormat,
            metricValue: req.recorderMetricValue,
            scoreUnit: req.scoreUnit,
            scorePrimary: req.recorderScorePrimary,
            scoreSecondary: req.recorderScoreSecondary,
          });

          return (
            <li
              key={req.participantId}
              data-testid={`partner-request-${req.participantId}`}
              className="p-3 sm:p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Link
                    href={`/training/drills/${req.challengeId}`}
                    className="text-sm font-bold text-black hover:underline"
                  >
                    {req.challengeTitle}
                  </Link>
                  <span className="text-xs font-bold text-neutral-500">· {dateLabel}</span>
                </div>
                <p className="text-xs font-medium text-neutral-700">
                  Recorded by <span className="font-bold text-black">{req.recordedByName}</span>
                  {" · "}Your score: <span className="font-bold text-black">{partnerScoreText}</span>
                  {partnerScoreText !== recorderScoreText && (
                    <span className="text-neutral-500"> ({req.recordedByName}: {recorderScoreText})</span>
                  )}
                </p>
                {req.notes && (
                  <p className="text-xs text-neutral-600 italic">&ldquo;{req.notes}&rdquo;</p>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={isHandling}
                  onClick={() => handleRespond(req.participantId, "accepted")}
                  aria-label={`Accept ${req.challengeTitle} from ${req.recordedByName}`}
                  className="min-h-[36px] px-3 rounded-xl bg-[#ccff00] hover:bg-[#b8e600] text-black border-2 border-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] inline-flex items-center gap-1 cursor-pointer touch-manipulation select-none disabled:opacity-50"
                >
                  <CheckIcon className="w-3.5 h-3.5 stroke-3" />
                  <span>Accept</span>
                </button>
                <button
                  type="button"
                  disabled={isHandling}
                  onClick={() => handleRespond(req.participantId, "rejected")}
                  aria-label={`Reject ${req.challengeTitle} from ${req.recordedByName}`}
                  className="min-h-[36px] px-3 rounded-xl bg-white hover:bg-rose-50 text-black hover:text-rose-700 border-2 border-black text-xs font-bold shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] inline-flex items-center gap-1 cursor-pointer touch-manipulation select-none disabled:opacity-50"
                >
                  <XIcon className="w-3.5 h-3.5" />
                  <span>Reject</span>
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

