"use client";

import type { ReactNode } from "react";
import { BackButton } from "@/components/ui/back-button";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PencilIcon } from "@/components/ui/icons";
import { MobileScrollHeader, MobileScrollStatusPill } from "@/components/ui/mobile-scroll-header";
import { TournamentOptionsMenu } from "@/components/tournaments/tournament-options-menu";
import type { TournamentStatus } from "@/lib/domain/types";

export interface TournamentHeaderCardProps {
  readonly groupId: string;
  readonly tournamentId: string;
  readonly tournamentName: string;
  readonly status: TournamentStatus;
  readonly activeBadgeLabel?: string;
  readonly isOrganizer: boolean;
  readonly isPending: boolean;
  readonly editingName: boolean;
  readonly draftName: string;
  readonly onDraftNameChange: (value: string) => void;
  readonly onStartEditName: () => void;
  readonly onCancelEditName: () => void;
  readonly onSaveName: () => void;
  readonly onToggleStatus: () => void;
  readonly subtitle: ReactNode;
  readonly rightAction?: ReactNode;
  readonly footer?: ReactNode;
}

export function TournamentHeaderCard({
  groupId,
  tournamentId,
  tournamentName,
  status,
  activeBadgeLabel = "Active",
  isOrganizer,
  isPending,
  editingName,
  draftName,
  onDraftNameChange,
  onStartEditName,
  onCancelEditName,
  onSaveName,
  onToggleStatus,
  subtitle,
  rightAction,
  footer,
}: TournamentHeaderCardProps) {
  return (
    <MobileScrollHeader
      backHref={`/g/${groupId}`}
      backLabel="Back to group"
      title={tournamentName}
      rightSlot={
        <MobileScrollStatusPill
          label={status === "completed" ? "Completed" : activeBadgeLabel}
          tone={status === "completed" ? "confirmed" : "accent"}
        />
      }
    >
      <header className="bg-surface border-[3px] border-black rounded-3xl p-5 sm:p-6 space-y-3">
      <div className="flex items-center justify-between">
        <BackButton
          href={`/g/${groupId}`}
          label="Group"
          ariaLabel="Back to group"
        />
        <div className="flex items-center gap-2">
          <Badge variant={status === "completed" ? "success" : "default"}>
            {status === "completed" ? "Completed" : activeBadgeLabel}
          </Badge>
          {isOrganizer && (
            <TournamentOptionsMenu
              groupId={groupId}
              tournamentId={tournamentId}
              tournamentName={tournamentName}
              status={status}
              onToggleStatus={onToggleStatus}
            />
          )}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2">
        <div className="min-w-0 flex-1">
          {editingName && isOrganizer ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onSaveName();
              }}
              className="flex flex-wrap items-center gap-2"
            >
              <input
                type="text"
                aria-label="Tournament name"
                required
                value={draftName}
                onChange={(e) => onDraftNameChange(e.target.value)}
                className="min-w-0 max-w-xs font-display text-2xl sm:text-3xl font-black uppercase bg-white border-2 border-black rounded-xl px-3 py-1.5 shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
                autoFocus
              />
              <Button
                size="sm"
                variant="primary"
                type="submit"
                disabled={isPending || !draftName.trim()}
                className="font-bold"
              >
                Save
              </Button>
              <button
                type="button"
                onClick={onCancelEditName}
                className="rounded-xl border-2 border-black bg-white px-3 py-1.5 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100"
              >
                Cancel
              </button>
            </form>
          ) : (
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl sm:text-3xl font-black uppercase tracking-tight text-black leading-tight">
                {tournamentName}
              </h1>
              {isOrganizer && (
                <button
                  type="button"
                  onClick={onStartEditName}
                  aria-label="Edit tournament name"
                  title="Edit tournament name"
                  className="inline-flex shrink-0 items-center justify-center rounded-lg border-2 border-black bg-white p-1.5 text-black shadow-[2px_2px_0px_0px_#000] hover:bg-warning active:translate-x-0.5 active:translate-y-0.5"
                >
                  <PencilIcon className="h-2 w-2" />
                </button>
              )}
            </div>
          )}
          <p className="text-xs font-bold text-neutral-600 mt-0.5">{subtitle}</p>
        </div>
        {rightAction}
      </div>
      {footer}
      </header>
    </MobileScrollHeader>
  );
}
