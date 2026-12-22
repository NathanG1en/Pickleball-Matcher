"use client";

import React from "react";
import { AddGuestForm, type AddGuestFormProps } from "@/components/players/add-guest-form";
import { AvatarContent } from "@/components/players/avatar-content";
import { togglePinnedPlayer } from "@/components/players/pinned-players";
import { CourtPresetList } from "@/components/sessions/session-summary-parts";
import { Badge, SearchBar } from "@/components/ui";
import { PinIcon } from "@/components/ui/icons";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import { formatDupr } from "@/lib/domain/rating-display";
import type { AttendanceRecord, PlayerRecord } from "@/lib/domain/types";
import type { CourtChoice } from "@/lib/matchmaking/court-rebalance";

export interface SessionAttendanceTabProps {
  readonly groupId: string;
  readonly canManage: boolean;
  readonly isPending: boolean;
  readonly isCourtConfigPending: boolean;
  readonly attendance: readonly AttendanceRecord[];
  readonly pinnedPlayerIds: ReadonlySet<string>;
  /** Players matching the search, split into who is here now and who is not. */
  readonly searchQuery: string;
  readonly displayedPlayers: readonly PlayerRecord[];
  readonly presentPlayers: readonly PlayerRecord[];
  readonly absentPlayers: readonly PlayerRecord[];
  readonly isPresentNow: (playerId: string) => boolean;
  readonly onSearchQueryChange: (query: string) => void;
  readonly onToggleAttendance: (playerId: string, currentlyPresent: boolean) => Promise<void>;
  /** The inline add-guest form. */
  readonly isAddGuestOpen: boolean;
  readonly onAddGuestOpenChange: React.Dispatch<React.SetStateAction<boolean>>;
  readonly guestName: string;
  readonly guestGender: AddGuestFormProps["guestGender"];
  readonly guestRating: number;
  readonly onGuestNameChange: AddGuestFormProps["onGuestNameChange"];
  readonly onGuestGenderChange: AddGuestFormProps["onGuestGenderChange"];
  readonly onGuestRatingChange: AddGuestFormProps["onGuestRatingChange"];
  readonly onAddGuest: AddGuestFormProps["onSubmit"];
  readonly isAddingGuest: boolean;
  /** Court presets offered after attendance changes, or while the courts hold more spots than players. */
  readonly showRebalancePrompt: boolean;
  readonly isOverCapacity: boolean;
  readonly presentCount: number;
  readonly courtCount: number;
  readonly choices: CourtChoice[];
  readonly isChoiceCurrent: (choice: CourtChoice) => boolean;
  readonly onApplyChoice: (choice: CourtChoice) => void;
  readonly onDismissRebalancePrompt: () => void;
}

/** The Attendance tab: search, add a guest, court presets, and who is present or not. */
export function SessionAttendanceTab({
  groupId,
  canManage,
  isPending,
  isCourtConfigPending,
  attendance,
  pinnedPlayerIds,
  searchQuery,
  displayedPlayers,
  presentPlayers,
  absentPlayers,
  isPresentNow,
  onSearchQueryChange,
  onToggleAttendance,
  isAddGuestOpen,
  onAddGuestOpenChange,
  guestName,
  guestGender,
  guestRating,
  onGuestNameChange,
  onGuestGenderChange,
  onGuestRatingChange,
  onAddGuest,
  isAddingGuest,
  showRebalancePrompt,
  isOverCapacity,
  presentCount,
  courtCount,
  choices,
  isChoiceCurrent,
  onApplyChoice,
  onDismissRebalancePrompt,
}: SessionAttendanceTabProps) {
  const renderAttendanceRow = (p: (typeof displayedPlayers)[number], muted = false) => {
    const rec = attendance.find((a) => a.playerId === p.id);
    const isPresent = rec ? rec.leftRound === null : false;
    const isPinned = pinnedPlayerIds.has(p.id);
    const avatarBgClass = getAvatarBgClass(p.name, p.avatarColor);

    return (
      <div
        key={p.id}
        data-testid={`attendance-row-${p.name}`}
        className="flex items-center justify-between gap-2 min-h-[44px] py-1.5"
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {canManage ? (
            <button
              type="button"
              onClick={() => togglePinnedPlayer(groupId, p.id)}
              aria-label={isPinned ? `Unpin ${p.name}` : `Pin ${p.name} to top`}
              title={isPinned ? "Unpin player" : "Pin player to top"}
              data-testid={`pin-player-${p.name}`}
              className={`relative w-8 h-8 rounded-full border-2 border-black ${avatarBgClass} flex items-center justify-center text-xs font-black text-black shrink-0 cursor-pointer transition-transform active:scale-95 select-none before:absolute before:-inset-1.5 before:content-['']`}
            >
              <AvatarContent
                name={p.name}
                avatarIcon={p.avatarIcon}
                iconClassName="w-4 h-4 text-black"
              />
              {isPinned && (
                <span className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-black text-accent flex items-center justify-center border border-white">
                  <PinIcon className="w-2 h-2" filled={true} />
                </span>
              )}
            </button>
          ) : (
            <div className={`relative w-8 h-8 rounded-full border-2 border-black ${avatarBgClass} flex items-center justify-center text-xs font-black text-black shrink-0 select-none`}>
              <AvatarContent
                name={p.name}
                avatarIcon={p.avatarIcon}
                iconClassName="w-4 h-4 text-black"
              />
            </div>
          )}
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className={`font-bold text-sm truncate ${muted ? "text-neutral-600" : "text-black"}`}>
              {p.name}
            </span>
            <span className="text-xs font-semibold text-neutral-500 shrink-0">
              · {formatDupr(p.rating)}
            </span>
          </div>
        </div>
        <div className="flex items-center shrink-0">
          {canManage ? (
            <div
              role="group"
              aria-label={`Attendance for ${p.name}`}
              data-testid={`attendance-toggle-${p.name}`}
              className="inline-flex items-center rounded-lg border-[1.5px] border-black bg-neutral-100 p-0.5"
            >
              <button
                type="button"
                onClick={() => {
                  if (!isPresent) void onToggleAttendance(p.id, false);
                }}
                disabled={isPending}
                aria-pressed={isPresent}
                title="Mark Present"
                data-testid={`attendance-present-${p.name}`}
                className={`relative rounded-md px-2 py-0.5 text-xs font-bold transition-colors cursor-pointer touch-manipulation before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] ${
                  isPresent
                    ? "bg-accent text-black border border-black"
                    : "border border-transparent text-neutral-600 hover:text-black"
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                Present
              </button>
              <button
                type="button"
                onClick={() => {
                  if (isPresent) void onToggleAttendance(p.id, true);
                }}
                disabled={isPending}
                aria-pressed={!isPresent}
                title="Mark as not playing"
                data-testid={`attendance-left-${p.name}`}
                className={`relative rounded-md px-2 py-0.5 text-xs font-bold transition-colors cursor-pointer touch-manipulation before:absolute before:-inset-y-2 before:inset-x-0 before:content-[''] ${
                  !isPresent
                    ? "bg-neutral-300 text-black border border-black"
                    : "border border-transparent text-neutral-600 hover:text-black"
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {rec ? "Left" : "Not here"}
              </button>
            </div>
          ) : (
            <Badge variant={isPresent ? "success" : "muted"}>
              {isPresent ? "Present" : rec ? "Left" : "Not here"}
            </Badge>
          )}
        </div>
      </div>
    );
  };

  return (
    <div
      role="tabpanel"
      id="tabpanel-attendance"
      aria-labelledby="tab-attendance"
      className="space-y-4"
    >
      {/* Same-row Search + Add Guest Trigger */}
      <div className="flex flex-wrap items-center gap-2">
        <SearchBar
          size="md"
          containerClassName="flex-1 min-w-[10rem]"
          value={searchQuery}
          onChange={(e) => onSearchQueryChange(e.target.value)}
          onClear={() => onSearchQueryChange("")}
          clearAriaLabel="Clear attendance search"
          placeholder="Search attendance by name..."
          aria-label="Search attendance"
          data-testid="session-attendance-search"
        />
        {canManage && (
          <button
            type="button"
            onClick={() => onAddGuestOpenChange((prev) => !prev)}
            aria-expanded={isAddGuestOpen}
            aria-controls="session-add-guest-form"
            data-testid="toggle-session-add-guest"
            className={`min-h-10 py-2 px-3 rounded-xl border-[1.5px] border-black text-xs font-bold leading-tight shrink-0 cursor-pointer transition-colors ${
              isAddGuestOpen ? "bg-accent text-black" : "bg-white text-black hover:bg-neutral-50"
            }`}
          >
            + Guest
          </button>
        )}
      </div>

      {canManage && isAddGuestOpen && (
        <AddGuestForm
          id="session-add-guest-form"
          guestName={guestName}
          onGuestNameChange={onGuestNameChange}
          guestGender={guestGender}
          onGuestGenderChange={onGuestGenderChange}
          guestRating={guestRating}
          onGuestRatingChange={onGuestRatingChange}
          onSubmit={onAddGuest}
          isSubmitting={isAddingGuest}
          showRosterNote={true}
          nameInputId="session-guest-name"
          ratingId="session-guest-rating"
          ratingTestId="session-guest-rating"
          className="pb-4 border-b border-divider"
        />
      )}

      {displayedPlayers.length === 0 ? (
        <div className="p-6 text-center rounded-xl border border-dashed border-neutral-300">
          <p className="text-sm font-bold text-neutral-600">
            No players match &ldquo;{searchQuery}&rdquo;
          </p>
          <button
            type="button"
            onClick={() => onSearchQueryChange("")}
            className="mt-2 text-sm font-bold text-black underline cursor-pointer"
          >
            Clear search
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {showRebalancePrompt && canManage && (
            <div
              data-testid="guided-court-choice-card"
              className="pb-4 border-b border-divider space-y-2"
            >
              <div className="flex items-center justify-between">
                <span className="font-display text-base sm:text-lg font-black uppercase tracking-wider text-neutral-800 block">
                  Quick Presets ({presentCount} Present)
                </span>
                {!isOverCapacity && (
                  <button
                    type="button"
                    onClick={() => onDismissRebalancePrompt()}
                    className="text-neutral-600 hover:text-black font-black text-xs p-1 cursor-pointer"
                    aria-label="Dismiss court recommendation"
                  >
                    ✕
                  </button>
                )}
              </div>
              <CourtPresetList
                choices={choices}
                presentCount={presentCount}
                courtCount={courtCount}
                isChoiceCurrent={isChoiceCurrent}
                isChoiceDisabled={(_choice, isCurrent) => isPending || isCourtConfigPending || isCurrent}
                testIdPrefix="guided-choice"
                onApplyChoice={onApplyChoice}
              />
            </div>
          )}

          {/* Present Section */}
          <div>
            <div className="flex items-center justify-between pb-2 border-b border-divider">
              <h4 className="font-display text-base sm:text-lg font-black uppercase tracking-wider text-black">
                Present ({displayedPlayers.filter((p) => isPresentNow(p.id)).length})
              </h4>
              <span className="text-xs font-semibold text-neutral-500">
                Active in matchmaking
              </span>
            </div>

            {presentPlayers.length === 0 ? (
              <p className="text-xs font-bold text-neutral-600 italic py-3">
                No players currently marked present.
              </p>
            ) : (
              <div className="divide-y divide-divider" data-testid="attendance-present-list">
                {presentPlayers.map((p) => renderAttendanceRow(p, false))}
              </div>
            )}
          </div>

          {/* Not Present / Left Section */}
          <div className="pt-2 border-t border-divider">
            <div className="flex items-center justify-between pb-2 border-b border-divider">
              <h4 className="font-display text-base sm:text-lg font-black uppercase tracking-wider text-neutral-700">
                Not here / Left ({displayedPlayers.filter((p) => !isPresentNow(p.id)).length})
              </h4>
              <span className="text-xs font-semibold text-neutral-500">
                Sitting out
              </span>
            </div>

            {absentPlayers.length === 0 ? (
              <p className="text-xs font-bold text-neutral-600 italic py-3">
                All players are currently present.
              </p>
            ) : (
              <div className="divide-y divide-divider" data-testid="attendance-not-present-list">
                {absentPlayers.map((p) => renderAttendanceRow(p, true))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
