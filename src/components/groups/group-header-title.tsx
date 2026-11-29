"use client";

import { useRef } from "react";
import { AnimatedSessionSignOffIcon } from "@/components/sessions/session-signoff";

export function GroupHeaderTitle({
  groupId,
  latestCompletedSessionId = null,
  groupName,
  isPublic,
  playerCount,
}: {
  groupId?: string;
  latestCompletedSessionId?: string | null;
  groupName: string;
  isPublic: boolean;
  playerCount: number;
}) {
  const nameRef = useRef<HTMLHeadingElement>(null);

  const triggerNameNudge = () => {
    const heading = nameRef.current;
    if (!heading || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    heading.dataset.motion = "rest";
    // Force reflow so rapid clicks can re-trigger the sideways nudge cleanly.
    void heading.offsetWidth;
    heading.dataset.motion = "nudge";
  };

  return (
    <div className="flex items-center gap-3.5 sm:gap-4 min-w-0">
      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border-2 border-black bg-[#ecfdf5] flex items-center justify-center shrink-0 overflow-hidden">
        <AnimatedSessionSignOffIcon
          groupId={groupId}
          sessionId={latestCompletedSessionId}
          onReplay={triggerNameNudge}
          className="w-full h-full rounded-2xl"
        />
      </div>
      <div className="min-w-0 flex-1">
        <h1
          ref={nameRef}
          data-motion="rest"
          onAnimationEnd={(e) => {
            if (e.animationName === "group-name-nudge") {
              e.currentTarget.dataset.motion = "rest";
            }
          }}
          className="group-name-nudge font-display text-2xl sm:text-3xl lg:text-4xl font-black uppercase text-black tracking-tight truncate min-w-0"
        >
          {groupName}
        </h1>
        <div className="flex items-center gap-2 flex-wrap mt-1">
          <span
            data-testid="group-privacy-badge"
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold ${
              isPublic ? "bg-emerald-100 text-emerald-900" : "bg-neutral-100 text-neutral-800"
            }`}
          >
            {isPublic ? "Public Group" : "Private Group"}
          </span>
          <span aria-hidden="true" className="text-xs font-bold text-neutral-600">·</span>
          <span className="text-xs font-bold text-neutral-600">
            {playerCount} {playerCount === 1 ? "player" : "players"}
          </span>
        </div>
      </div>
    </div>
  );
}

