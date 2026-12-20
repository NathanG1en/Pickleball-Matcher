"use client";

import React, { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Modal } from "@/components/ui/modal";
import { isStaleSessionError } from "@/lib/sessions/stale-session";
import {
  deleteSessionAction,
  duplicateSessionAction,
  updateSessionNameAction,
} from "@/app/actions/sessions";
import { updateOpenPlaySessionDateAction } from "@/app/actions/open-play";
import {
  buildSessionDateFromInput,
  formatSessionDate,
  toLocalDateInputValue,
} from "@/lib/utils/date";
import type { SessionRecord } from "@/lib/domain/types";
import {
  ArrowDownToLineIcon,
  ArrowLeftRightIcon,
  CalendarIcon,
  CheckIcon,
  CopyIcon,
  ImportIcon,
  LinkIcon,
  LogOutIcon,
  PencilIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "@/components/ui/icons";

export interface SessionOptionsMenuProps {
  readonly groupId: string;
  readonly sessionId: string;
  readonly sessionName?: string | null;
  readonly sessionDate?: Date | string | number | null;
  readonly sessionType?: "regular" | "open_play";
  readonly redirectTo?: string;
  readonly onDeleted?: () => void;
  readonly onDuplicated?: (newSession: SessionRecord) => void;
  readonly onRenamed?: (newName: string) => void;
  readonly onDateUpdated?: (updatedSession: SessionRecord) => void;
  readonly onUndoLatestRound?: () => void;
  /** Sends the round in progress back to setup with its lineup unchanged. */
  readonly onEditLineup?: () => void;
  readonly onEndSession?: () => void;
  readonly onShareSession?: () => void;
  readonly onImportPlayers?: () => void;
  readonly onExportResults?: () => void;
  readonly latestRoundNumber?: number;
  readonly dataTestId?: string;
  readonly variant?: "default" | "compact";
  readonly buttonClassName?: string;
  readonly initialDeleteModalOpen?: boolean;
  readonly initialMenuOpen?: boolean;
}

export function SessionOptionsMenu({
  groupId,
  sessionId,
  sessionName,
  sessionDate,
  sessionType,
  redirectTo,
  onDeleted,
  onDuplicated,
  onRenamed,
  onDateUpdated,
  onUndoLatestRound,
  onEditLineup,
  onEndSession,
  onShareSession,
  onImportPlayers,
  onExportResults,
  latestRoundNumber,
  dataTestId = "session-options-menu-button",
  variant = "default",
  buttonClassName,
  initialDeleteModalOpen = false,
  initialMenuOpen = false,
}: SessionOptionsMenuProps) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(initialMenuOpen);
  const [linkCopied, setLinkCopied] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [showRenameModal, setShowRenameModal] = useState(false);
  const [renameInput, setRenameInput] = useState(sessionName ?? "");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [showDateModal, setShowDateModal] = useState(false);
  const [dateInput, setDateInput] = useState(() =>
    sessionDate ? toLocalDateInputValue(sessionDate) : toLocalDateInputValue(),
  );
  const [dateError, setDateError] = useState<string | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(initialDeleteModalOpen);
  const [showDuplicateModal, setShowDuplicateModal] = useState(false);
  const [isPending, setIsPending] = useState(false);
  const [error, setRawError] = useState<string | null>(null);
  const setError = (message: string | null) => {
    if (message && isStaleSessionError(message)) {
      setRawError(null);
      router.refresh();
      return;
    }
    setRawError(message);
  };
  const menuRef = useRef<HTMLDivElement>(null);

  const effectiveSessionName =
    sessionName?.trim() ||
    (sessionDate ? formatSessionDate(sessionDate) : null);

  const handleToggleMenu = (e: React.MouseEvent) => {
    e.stopPropagation();
    setMenuOpen((prev) => {
      const next = !prev;
      if (next && menuRef.current) {
        const rect = menuRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const menuHeight = 220;
        setOpenUpward(spaceBelow < menuHeight + 16 && rect.top > menuHeight);
      }
      return next;
    });
  };

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleOpenRename = () => {
    setMenuOpen(false);
    setRenameInput(sessionName ?? "");
    setRenameError(null);
    setShowRenameModal(true);
  };

  const handleCloseRename = () => {
    if (isPending) return;
    setRenameInput(sessionName ?? "");
    setRenameError(null);
    setShowRenameModal(false);
  };

  const handleConfirmRename = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = renameInput.trim();
    if (!trimmed || isPending) return;
    if (trimmed === (sessionName ?? "").trim()) {
      setShowRenameModal(false);
      return;
    }
    setIsPending(true);
    setRenameError(null);
    try {
      const res = await updateSessionNameAction({
        groupId,
        sessionId,
        name: trimmed,
      });
      if (res.ok) {
        setShowRenameModal(false);
        setIsPending(false);
        onRenamed?.(trimmed);
        router.refresh();
      } else {
        setRenameError(res.error ?? "Failed to rename session.");
        setIsPending(false);
      }
    } catch (err) {
      setRenameError(err instanceof Error ? err.message : "Failed to rename session.");
      setIsPending(false);
    }
  };

  const handleOpenDateModal = () => {
    setMenuOpen(false);
    setDateInput(sessionDate ? toLocalDateInputValue(sessionDate) : toLocalDateInputValue());
    setDateError(null);
    setShowDateModal(true);
  };

  const handleCloseDateModal = () => {
    if (isPending) return;
    setDateError(null);
    setShowDateModal(false);
  };

  const handleConfirmDateChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateInput || isPending) return;
    const currentDateStr = sessionDate ? toLocalDateInputValue(sessionDate) : "";
    if (dateInput === currentDateStr) {
      setShowDateModal(false);
      return;
    }
    const targetDate = buildSessionDateFromInput(dateInput, sessionDate ?? new Date());
    if (!targetDate) {
      setDateError("Enter a valid session date.");
      return;
    }
    setIsPending(true);
    setDateError(null);
    try {
      const res = await updateOpenPlaySessionDateAction({
        groupId,
        sessionId,
        startedAt: targetDate.toISOString(),
      });
      if (res.ok) {
        setShowDateModal(false);
        setIsPending(false);
        onDateUpdated?.(res.data);
        router.refresh();
      } else {
        setDateError(res.error ?? "Failed to update session date.");
        setIsPending(false);
      }
    } catch (err) {
      setDateError(err instanceof Error ? err.message : "Failed to update session date.");
      setIsPending(false);
    }
  };

  const handleOpenDelete = () => {
    setMenuOpen(false);
    setError(null);
    setShowDeleteModal(true);
  };

  const handleCloseDelete = () => {
    if (isPending) return;
    setError(null);
    setShowDeleteModal(false);
  };

  const handleConfirmDelete = async () => {
    setIsPending(true);
    setError(null);
    try {
      const res = await deleteSessionAction({ groupId, sessionId });
      if (res.ok) {
        setShowDeleteModal(false);
        setIsPending(false);
        onDeleted?.();
        if (redirectTo) {
          router.replace(redirectTo);
        }
        router.refresh();
      } else {
        setError(res.error ?? "Failed to delete session.");
        setIsPending(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete session.");
      setIsPending(false);
    }
  };

  const handleOpenDuplicate = () => {
    setMenuOpen(false);
    setError(null);
    setShowDuplicateModal(true);
  };

  const handleCloseDuplicate = () => {
    if (isPending) return;
    setError(null);
    setShowDuplicateModal(false);
  };

  const handleConfirmDuplicate = async () => {
    setIsPending(true);
    setError(null);
    try {
      const res = await duplicateSessionAction({ groupId, sessionId });
      if (res.ok) {
        setShowDuplicateModal(false);
        setIsPending(false);
        onDuplicated?.(res.data);
        router.push(`/g/${groupId}/sessions/${res.data.id}`);
        router.refresh();
      } else {
        setError(res.error ?? "Failed to duplicate session.");
        setIsPending(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to duplicate session.");
      setIsPending(false);
    }
  };

  return (
    <div className="relative inline-block" ref={menuRef}>
      <button
        type="button"
        onClick={handleToggleMenu}
        aria-label="Session options"
        aria-expanded={menuOpen}
        data-testid={dataTestId}
        className={
          buttonClassName
            ? buttonClassName
            : variant === "compact"
            ? "flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-neutral-600 hover:bg-neutral-100 hover:text-black text-base font-black leading-none select-none transition-colors"
            : "flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border-2 border-black bg-white text-xl font-black leading-none text-black shadow-[2px_2px_0px_0px_#000] hover:bg-accent active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] select-none transition-[transform,background-color,box-shadow]"
        }
      >
        ···
      </button>

      {menuOpen && (
        <div
          role="menu"
          aria-label="Session actions"
          className={`absolute right-0 ${
            openUpward ? "bottom-full mb-1.5 dropdown-animate-up" : "top-full mt-1.5 dropdown-animate"
          } z-40 w-[260px] max-w-[calc(100vw-32px)] rounded-[20px] border-[2.5px] border-black bg-white p-2 space-y-0.5`}
        >
          {onShareSession && (
            <button
              type="button"
              role="menuitem"
              data-testid="share-session-menu-item"
              onClick={() => {
                onShareSession();
                setLinkCopied(true);
                setTimeout(() => {
                  setLinkCopied(false);
                  setMenuOpen(false);
                }, 900);
              }}
              className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
            >
              {linkCopied ? (
                <CheckIcon className="w-[18px] h-[18px] shrink-0 text-emerald-700 stroke-2" />
              ) : (
                <LinkIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
              )}
              <span>{linkCopied ? "Link Copied!" : "Share Session Link"}</span>
            </button>
          )}
          {onImportPlayers && (
            <button
              type="button"
              role="menuitem"
              data-testid="import-players-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onImportPlayers();
              }}
              className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
            >
              <ImportIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
              <span>Import Players</span>
            </button>
          )}
          {onExportResults && (
            <button
              type="button"
              role="menuitem"
              data-testid="export-results-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onExportResults();
              }}
              className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
            >
              <ArrowDownToLineIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
              <span>Export Results</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            data-testid="rename-session-menu-item"
            onClick={handleOpenRename}
            className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
          >
            <PencilIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
            <span>Rename Session</span>
          </button>
          {sessionType === "open_play" && (
            <button
              type="button"
              role="menuitem"
              data-testid="change-session-date-menu-item"
              onClick={handleOpenDateModal}
              className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
            >
              <CalendarIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
              <span>Change Date</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            data-testid="duplicate-session-menu-item"
            onClick={handleOpenDuplicate}
            className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
          >
            <CopyIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
            <span>Duplicate Session</span>
          </button>
          {onEditLineup && latestRoundNumber ? (
            <button
              type="button"
              role="menuitem"
              data-testid="edit-lineup-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onEditLineup();
              }}
              className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
            >
              <ArrowLeftRightIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
              <span>Edit Round {latestRoundNumber} Lineup</span>
            </button>
          ) : null}
          {onUndoLatestRound && latestRoundNumber ? (
            <button
              type="button"
              role="menuitem"
              data-testid="undo-round-menu-item"
              onClick={() => {
                setMenuOpen(false);
                onUndoLatestRound();
              }}
              className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
            >
              <RotateCcwIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
              <span>Undo Round {latestRoundNumber}</span>
            </button>
          ) : null}
          <div className="my-1 border-t border-neutral-300" role="separator" />
          {onEndSession && (
            <button
              type="button"
              role="menuitem"
              data-testid="end-session-button"
              onClick={() => {
                setMenuOpen(false);
                onEndSession();
              }}
              className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-danger-text hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
            >
              <LogOutIcon className="w-[18px] h-[18px] shrink-0 text-danger-text stroke-2" />
              <span>End Session</span>
            </button>
          )}
          <button
            type="button"
            role="menuitem"
            data-testid="delete-session-menu-item"
            onClick={handleOpenDelete}
            className="flex w-full min-h-[48px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-danger-text hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
          >
            <Trash2Icon className="w-[18px] h-[18px] shrink-0 text-danger-text stroke-2" />
            <span>Delete Session</span>
          </button>
        </div>
      )}

      <Modal
        isOpen={showRenameModal}
        onClose={handleCloseRename}
        title="Rename Session"
        description="Enter a new name for this session."
        size="sm"
        role="dialog"
      >
        <form onSubmit={handleConfirmRename} className="space-y-4 pt-2">
          <div>
            <label
              htmlFor="rename-session-name-input"
              className="block text-xs font-bold text-black mb-1.5"
            >
              Session Name
            </label>
            <input
              id="rename-session-name-input"
              type="text"
              required
              maxLength={80}
              placeholder="Session name..."
              value={renameInput}
              onChange={(e) => setRenameInput(e.target.value)}
              disabled={isPending}
              autoFocus
              className="w-full p-2.5 rounded-xl border-2 border-black bg-white text-base font-bold shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
            />
          </div>

          {renameError && (
            <p role="alert" className="text-xs font-bold text-red-600">
              {renameError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleCloseRename}
              disabled={isPending}
              className="px-4 py-2 rounded-xl border-2 border-black bg-white text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending || !renameInput.trim()}
              data-testid="confirm-rename-session-button"
              className="px-4 py-2 rounded-xl border-2 border-black bg-accent text-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-accent-hover active:translate-x-0.5 active:translate-y-0.5 disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 cursor-pointer"
            >
              {isPending ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={showDateModal}
        onClose={handleCloseDateModal}
        title="Change Session Date"
        description="Backdate this open play session to the day it was played."
        size="sm"
        role="dialog"
      >
        <form onSubmit={handleConfirmDateChange} className="space-y-4 pt-2">
          <div>
            <label
              htmlFor="change-session-date-input"
              className="block text-xs font-bold text-black mb-1.5"
            >
              Session Date
            </label>
            <input
              id="change-session-date-input"
              type="date"
              required
              max={toLocalDateInputValue()}
              value={dateInput}
              onChange={(e) => setDateInput(e.target.value)}
              disabled={isPending}
              data-testid="change-session-date-input"
              className="w-full p-2.5 rounded-xl border-2 border-black bg-white text-base font-bold shadow-[2px_2px_0px_0px_#000] focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
            />
          </div>

          {dateError && (
            <p role="alert" className="text-xs font-bold text-red-600">
              {dateError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={handleCloseDateModal}
              disabled={isPending}
              className="px-4 py-2 rounded-xl border-2 border-black bg-white text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 cursor-pointer disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isPending || !dateInput}
              data-testid="confirm-change-session-date-button"
              className="px-4 py-2 rounded-xl border-2 border-black bg-accent text-black text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-accent-hover active:translate-x-0.5 active:translate-y-0.5 disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 cursor-pointer"
            >
              {isPending ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={showDuplicateModal}
        onClose={handleCloseDuplicate}
        onConfirm={handleConfirmDuplicate}
        title="Duplicate Session"
        description={
          <div className="space-y-3">
            <p>
              Are you sure you want to duplicate {effectiveSessionName ? `the session "${effectiveSessionName}"` : "this session"}? A new session will be created
              with attendance copied from the end of this session, and its name will be set to today&apos;s date.
            </p>
            {error && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-red-100 border border-red-500 text-red-800 text-xs font-bold"
              >
                {error}
              </div>
            )}
          </div>
        }
        confirmText={isPending ? "Duplicating..." : "Duplicate Session"}
        cancelText="Cancel"
        confirmVariant="primary"
        confirmDataTestId="confirm-duplicate-session-button"
        disabled={isPending}
      />

      <ConfirmDialog
        isOpen={showDeleteModal}
        onClose={handleCloseDelete}
        onConfirm={handleConfirmDelete}
        title="Delete Session"
        description={
          <div className="space-y-3">
            <p>
              Are you sure you want to delete {effectiveSessionName ? `the session "${effectiveSessionName}"` : "this session"}? All rounds, matches, and
              scores in this session will be permanently deleted. This action cannot be undone.
            </p>
            {error && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-red-100 border border-red-500 text-red-800 text-xs font-bold"
              >
                {error}
              </div>
            )}
          </div>
        }
        confirmText={isPending ? "Deleting..." : "Delete Session"}
        cancelText="Cancel"
        confirmVariant="danger"
        confirmDataTestId="confirm-delete-session-button"
        disabled={isPending}
      />
    </div>
  );
}

