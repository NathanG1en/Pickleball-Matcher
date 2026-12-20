"use client";

import { useSyncExternalStore } from "react";
import { AvatarContent } from "@/components/players/avatar-content";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import type { CourtPollVoter } from "@/lib/polls/types";

const NARROW_SCREEN_QUERY = "(max-width: 379px)";

function subscribeNarrowScreen(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  const mql = window.matchMedia(NARROW_SCREEN_QUERY);
  mql.addEventListener("change", callback);
  return () => mql.removeEventListener("change", callback);
}

function getNarrowScreenSnapshot() {
  if (typeof window === "undefined") return false;
  return window.matchMedia(NARROW_SCREEN_QUERY).matches;
}

function getNarrowScreenServerSnapshot() {
  return false;
}

export interface VoterAvatarStackProps {
  readonly voters: readonly CourtPollVoter[];
  readonly onOpen: () => void;
  readonly ariaLabel?: string;
  readonly testId?: string;
  readonly className?: string;
  readonly maxVisibleOverride?: number;
}

export function VoterAvatarStack({
  voters,
  onOpen,
  ariaLabel,
  testId,
  className = "",
  maxVisibleOverride,
}: VoterAvatarStackProps) {
  const isNarrow = useSyncExternalStore(
    subscribeNarrowScreen,
    getNarrowScreenSnapshot,
    getNarrowScreenServerSnapshot,
  );

  if (voters.length === 0) {
    return null;
  }

  const maxVisible = maxVisibleOverride ?? (isNarrow ? 2 : 3);
  const visibleVoters = voters.slice(0, maxVisible);
  const remainderCount = Math.max(0, voters.length - maxVisible);
  const countText = `${voters.length} ${voters.length === 1 ? "player" : "players"}`;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
      aria-label={ariaLabel ?? `View ${countText} who voted`}
      data-testid={testId}
      className={`inline-flex h-[22px] items-center rounded-full align-middle transition-transform active:scale-95 cursor-pointer ${className}`}
    >
      <span className="inline-flex h-[22px] items-center" aria-hidden="true">
        {visibleVoters.map((voter, index) => (
          <span
            key={`${voter.accountId}-${index}`}
            title={voter.name}
            style={{ zIndex: index + 1 }}
            className={`relative inline-flex h-[22px] w-[22px] items-center justify-center rounded-full border-2 border-black ${getAvatarBgClass(voter.name, voter.avatarColor)} text-[9px] font-black leading-none text-black shrink-0 select-none ${
              index > 0 ? "-ml-[6px]" : ""
            }`}
          >
            <AvatarContent
              name={voter.name}
              avatarIcon={voter.avatarIcon}
              iconClassName="h-3 w-3 text-black"
            />
          </span>
        ))}
        {remainderCount > 0 && (
          <span
            data-testid={testId ? `${testId}-remainder` : undefined}
            style={{ zIndex: visibleVoters.length + 1 }}
            className="relative -ml-[6px] inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-full border-2 border-black bg-black px-1 font-mono text-[10px] font-black leading-none text-[#ccff00] shrink-0 select-none"
          >
            +{remainderCount}
          </span>
        )}
      </span>
    </button>
  );
}

export interface VoterListSheetProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly subtitle: string;
  readonly statusLabel: string;
  readonly voters: readonly CourtPollVoter[];
  readonly currentAccountId?: string | null;
}

export function VoterListSheet({
  isOpen,
  onClose,
  title,
  subtitle,
  statusLabel,
  voters,
  currentAccountId,
}: VoterListSheetProps) {
  const sortedVoters = currentAccountId
    ? [
        ...voters.filter((v) => v.accountId === currentAccountId),
        ...voters.filter((v) => v.accountId !== currentAccountId),
      ]
    : voters;

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel={`${title} voters`}
      dataTestId="voter-list-sheet"
      closeButtonTestId="close-voter-list-sheet"
    >
      <div className="space-y-4">
        <div className="pr-14">
          <h2 className="font-display text-2xl font-black uppercase text-black leading-tight break-words">
            {title}
          </h2>
          <p className="mt-0.5 text-sm font-bold text-neutral-500">{subtitle}</p>
        </div>

        <div className="border-t border-neutral-200" />

        <div
          data-testid="voter-list-sheet-scroll"
          className="max-h-[55dvh] overflow-y-auto overscroll-contain space-y-2.5 pr-0.5"
        >
          <ul className="space-y-2.5">
            {sortedVoters.map((voter, index) => {
              const isMe = Boolean(currentAccountId && voter.accountId === currentAccountId);
              return (
                <li
                  key={`${voter.accountId}-${index}`}
                  className="flex items-center justify-between gap-3 rounded-2xl border-2 border-black bg-[#FFFDF7] px-3.5 py-3"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <span
                      aria-hidden="true"
                      className={`inline-flex h-9 w-9 items-center justify-center rounded-full border-2 border-black ${getAvatarBgClass(voter.name, voter.avatarColor)} text-xs font-black text-black shrink-0 select-none`}
                    >
                      <AvatarContent
                        name={voter.name}
                        avatarIcon={voter.avatarIcon}
                        iconClassName="h-4 w-4 text-black"
                      />
                    </span>
                    <span className="min-w-0 truncate text-sm font-black text-black">
                      {isMe ? `You (${voter.name})` : voter.name}
                    </span>
                  </span>
                  {isMe ? (
                    <span className="shrink-0 rounded-full border-2 border-black bg-[#ccff00] px-2.5 py-0.5 text-[11px] font-black uppercase text-black">
                      YOU
                    </span>
                  ) : (
                    <span className="shrink-0 text-xs font-bold text-neutral-500">
                      {statusLabel}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </BottomSheet>
  );
}
