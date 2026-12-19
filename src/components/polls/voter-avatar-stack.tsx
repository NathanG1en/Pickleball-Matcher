"use client";

import { useId, useState } from "react";
import { AvatarContent } from "@/components/players/avatar-content";
import { ChevronDownIcon } from "@/components/ui/icons";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import type { CourtPollVoter } from "@/lib/polls/types";

const MAX_STACKED_AVATARS = 3;

export interface VoterAvatarStackProps {
  readonly voters: readonly CourtPollVoter[];
  readonly label?: string;
  readonly testId?: string;
  readonly className?: string;
  readonly defaultExpanded?: boolean;
}

export function VoterAvatarStack({
  voters,
  label,
  testId,
  className = "",
  defaultExpanded = false,
}: VoterAvatarStackProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const panelId = useId();

  if (voters.length === 0) {
    return null;
  }

  const visibleVoters = voters.slice(0, MAX_STACKED_AVATARS);
  const remainderCount = Math.max(0, voters.length - MAX_STACKED_AVATARS);
  const countText = `${voters.length} ${voters.length === 1 ? "player" : "players"}`;
  const buttonAriaLabel = label
    ? `${expanded ? "Hide" : "Show"} ${label.toLowerCase()} (${countText})`
    : `${expanded ? "Hide" : "Show"} voters (${countText})`;

  return (
    <div className={className}>
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        aria-controls={panelId}
        aria-label={buttonAriaLabel}
        data-testid={testId}
        className="inline-flex items-center gap-1.5 rounded-full py-0.5 pr-2 pl-0.5 text-left transition-colors hover:bg-black/5 active:scale-[0.98] cursor-pointer"
      >
        {label && (
          <span className="pl-1 text-[11px] font-bold text-neutral-600">{label}</span>
        )}
        <span className="flex items-center -space-x-2" aria-hidden="true">
          {visibleVoters.map((voter, index) => (
            <span
              key={`${voter.accountId}-${index}`}
              title={voter.name}
              style={{ zIndex: MAX_STACKED_AVATARS - index }}
              className={`relative inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-black ${getAvatarBgClass(voter.name, voter.avatarColor)} text-[10px] font-black text-black shrink-0 select-none`}
            >
              <AvatarContent
                name={voter.name}
                avatarIcon={voter.avatarIcon}
                iconClassName="h-3.5 w-3.5 text-black"
              />
            </span>
          ))}
          {remainderCount > 0 && (
            <span
              data-testid={testId ? `${testId}-remainder` : undefined}
              className="relative z-0 inline-flex h-7 min-w-7 items-center justify-center rounded-full border-2 border-black bg-neutral-100 px-1.5 font-mono text-[11px] font-black text-black shrink-0 select-none"
            >
              +{remainderCount}
            </span>
          )}
        </span>
        <ChevronDownIcon
          className={`h-3.5 w-3.5 text-neutral-600 stroke-[2.5] transition-transform duration-150 ${
            expanded ? "rotate-180" : ""
          }`}
        />
      </button>

      {expanded && (
        <div
          id={panelId}
          data-testid={testId ? `${testId}-list` : undefined}
          className="mt-2 max-h-44 overflow-y-auto overscroll-contain rounded-xl border-2 border-black bg-white p-2"
        >
          <ul className="space-y-1.5">
            {voters.map((voter, index) => (
              <li
                key={`${voter.accountId}-${index}`}
                className="flex items-center gap-2.5 px-1 py-0.5"
              >
                <span
                  aria-hidden="true"
                  className={`inline-flex h-7 w-7 items-center justify-center rounded-full border-2 border-black ${getAvatarBgClass(voter.name, voter.avatarColor)} text-[10px] font-black text-black shrink-0 select-none`}
                >
                  <AvatarContent
                    name={voter.name}
                    avatarIcon={voter.avatarIcon}
                    iconClassName="h-3.5 w-3.5 text-black"
                  />
                </span>
                <span className="min-w-0 truncate text-xs font-bold text-black">
                  {voter.name}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
