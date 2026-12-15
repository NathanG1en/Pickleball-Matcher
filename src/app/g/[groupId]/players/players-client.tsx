"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";

import { createPlayerAction, deletePlayerAction } from "@/app/actions/players";
import { ImportPlayersPanel } from "@/components/groups/import-players-panel";
import { PlayerSearchDrawer } from "@/components/groups/player-search-drawer";
import { PlayerRoster } from "@/components/players/player-roster";
import { Toast } from "@/components/ui";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { ArrowDownToLineIcon } from "@/components/ui/icons";
import type { PlayerRecord } from "@/lib/domain/types";
import { createIdempotencyKey } from "@/lib/utils/idempotency";

export function PlayersClient({
  groupId,
  initialPlayers,
  canManage = true,
  currentAccountId,
  isGroupMember = true,
}: {
  groupId: string;
  initialPlayers: readonly PlayerRecord[];
  canManage?: boolean;
  currentAccountId?: string | null;
  isGroupMember?: boolean;
}) {
  const router = useRouter();
  const [prevInitialPlayers, setPrevInitialPlayers] = useState(initialPlayers);
  const [players, setPlayers] = useState<readonly PlayerRecord[]>(initialPlayers);
  const [error, setError] = useState<string | null>(null);
  const [isPending, setIsPending] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importToast, setImportToast] = useState<string | null>(null);

  if (initialPlayers !== prevInitialPlayers) {
    setPrevInitialPlayers(initialPlayers);
    setPlayers(initialPlayers);
  }

  const handleAddPlayer = async (name: string, initialRating: number, gender?: "male" | "female") => {
    setIsPending(true);
    setError(null);
    try {
      const res = await createPlayerAction({
        groupId,
        name,
        gender,
        initialRating,
        idempotencyKey: createIdempotencyKey("p_add"),
      });
      if (res.ok) {
        setPlayers((prev) => [...prev, res.data]);
        router.refresh();
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to add player.");
    } finally {
      setIsPending(false);
    }
  };

  const handleDeletePlayer = async (player: PlayerRecord) => {
    setIsPending(true);
    setError(null);
    try {
      const res = await deletePlayerAction({
        groupId,
        playerId: player.id,
        idempotencyKey: createIdempotencyKey(`p_del_${player.id}`),
      });
      if (res.ok) {
        setPlayers((prev) => prev.filter((p) => p.id !== player.id));
        router.refresh();
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to delete player.");
    } finally {
      setIsPending(false);
    }
  };

  return (
    <div className="space-y-4">
      {importToast && (
        <Toast role="status" onDismiss={() => setImportToast(null)}>
          <span>{importToast}</span>
        </Toast>
      )}

      {error && (
        <div role="alert" className="p-4 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-sm">
          {error}
        </div>
      )}

      {canManage && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              data-testid="open-import-players-button"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 px-3.5 py-2 text-xs sm:text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-all cursor-pointer"
            >
              <ArrowDownToLineIcon className="h-4 w-4 shrink-0" />
              <span>Import Players</span>
            </button>
          </div>
          <PlayerSearchDrawer
            groupId={groupId}
            onPlayerAdded={(newP) => {
              setPlayers((prev) => {
                if (prev.some((p) => p.id === newP.id)) return prev;
                return [...prev, newP as PlayerRecord];
              });
              router.refresh();
            }}
          />
          <BottomSheet
            isOpen={isImportOpen}
            onClose={() => setIsImportOpen(false)}
            ariaLabel="Import players"
            closeButtonAriaLabel="Close import players dialog"
            dataTestId="import-players-sheet"
          >
            <div>
              <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
                Import Players
              </h2>
              <p className="text-xs font-bold text-neutral-600 mt-1">
                Paste a list, copy from another group, or upload a CSV.
              </p>
            </div>
            <ImportPlayersPanel
              groupId={groupId}
              existingPlayers={players}
              onImported={(added, summaryMessage) => {
                setPlayers((prev) => {
                  const existingIds = new Set(prev.map((p) => p.id));
                  const next = added.filter((p) => !existingIds.has(p.id));
                  return [...prev, ...next];
                });
                setIsImportOpen(false);
                setImportToast(summaryMessage);
                router.refresh();
              }}
            />
          </BottomSheet>
        </div>
      )}

      <PlayerRoster
        groupId={groupId}
        players={players}
        isPending={isPending}
        onAddPlayer={canManage ? handleAddPlayer : undefined}
        onDeletePlayer={canManage ? handleDeletePlayer : undefined}
        canManage={canManage}
        currentAccountId={currentAccountId}
        isGroupMember={isGroupMember}
      />
    </div>
  );
}
