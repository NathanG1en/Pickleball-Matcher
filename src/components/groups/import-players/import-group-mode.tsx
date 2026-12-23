"use client";

import { CustomDropdown } from "@/components/ui";
import { CheckIcon, LockIcon, UsersIcon } from "@/components/ui/icons";
import { formatDupr } from "@/lib/domain/rating-display";
import { IMPORT_PRIMARY_BUTTON_CLASS, ImportError } from "./import-shared";
import type { ImportFromGroup } from "./use-import-from-group";

/** Copy players from another of the viewer's groups. */
export function ImportGroupMode({
  fromGroup,
  groupId,
  isSessionImport,
  error,
  isImporting,
  onConfirm,
}: {
  fromGroup: ImportFromGroup;
  groupId: string;
  isSessionImport: boolean;
  error: string | null;
  isImporting: boolean;
  onConfirm: () => void;
}) {
  const {
    importableGroups,
    selectedSourceGroupId,
    sourceGroupPlayers,
    selectedSourcePlayerIds,
    selectableSourcePlayers,
  } = fromGroup;
  return (
    <div className="space-y-3">
      {fromGroup.loadingGroups ? (
        <div className="rounded-xl border-2 border-black bg-white p-4 text-center">
          <p className="text-xs font-bold text-neutral-600">Loading your groups…</p>
        </div>
      ) : !importableGroups || importableGroups.length === 0 ? (
        <div className="rounded-xl border-2 border-black bg-white p-4 text-center space-y-1">
          <UsersIcon className="h-5 w-5 mx-auto text-neutral-500" />
          <p className="text-xs font-bold text-neutral-700">
            No other groups available to import from.
          </p>
          <p className="text-[11px] font-bold text-neutral-500">
            Join or create another group to copy its roster here.
          </p>
        </div>
      ) : (
        <>
          <div className="space-y-1">
            <label
              htmlFor="import-source-group"
              className="block text-[11px] font-black uppercase tracking-wide text-neutral-700"
            >
              Choose a Group
            </label>
            <CustomDropdown
              id="import-source-group"
              ariaLabel="Choose source group"
              value={selectedSourceGroupId}
              onChange={fromGroup.selectSourceGroup}
              options={[
                { value: "", label: "Select a group…" },
                ...importableGroups.map((g) => ({
                  value: g.id,
                  label: `${g.name} (${g.playerCount})`,
                })),
              ]}
              sizeVariant="sm"
              className="w-full"
            />
          </div>

          {selectedSourceGroupId && (
            <>
              {fromGroup.loadingSourcePlayers ? (
                <div className="rounded-xl border-2 border-black bg-white p-4 text-center">
                  <p className="text-xs font-bold text-neutral-600">Loading players…</p>
                </div>
              ) : sourceGroupPlayers.length === 0 ? (
                <div className="rounded-xl border-2 border-black bg-white p-4 text-center">
                  <p className="text-xs font-bold text-neutral-600">
                    This group has no players on its roster yet.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <input
                      type="text"
                      value={fromGroup.groupPlayerSearch}
                      onChange={(e) => fromGroup.setGroupPlayerSearch(e.target.value)}
                      placeholder="Filter players…"
                      aria-label="Filter players from selected group"
                      className="flex-1 min-w-0 rounded-lg border-2 border-black bg-white px-2.5 py-1.5 text-xs font-bold text-black placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
                    />
                    {selectableSourcePlayers.length > 0 && (
                      <button
                        type="button"
                        onClick={fromGroup.toggleAll}
                        className="shrink-0 text-xs font-black text-black underline underline-offset-2 hover:text-neutral-700 cursor-pointer"
                      >
                        {selectedSourcePlayerIds.size === selectableSourcePlayers.length
                          ? "Deselect all"
                          : "Select all"}
                      </button>
                    )}
                  </div>

                  <ul className="rounded-xl border-2 border-black bg-white divide-y divide-neutral-200 max-h-56 overflow-y-auto">
                    {fromGroup.filteredSourcePlayers.map((player) => {
                      const alreadyImported = fromGroup.isAlreadyImported(player);
                      const checked = selectedSourcePlayerIds.has(player.sourcePlayerId);
                      return (
                        <li
                          key={player.sourcePlayerId}
                          className={`flex items-center justify-between gap-2.5 px-3 py-2 ${
                            alreadyImported ? "bg-neutral-50" : "bg-white"
                          }`}
                        >
                          <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={checked}
                              disabled={alreadyImported || isImporting}
                              onChange={() => fromGroup.togglePlayer(player.sourcePlayerId)}
                              className="h-4 w-4 rounded border-2 border-black accent-black shrink-0 cursor-pointer disabled:cursor-not-allowed"
                            />
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className={`text-sm font-black truncate ${
                                    alreadyImported ? "text-neutral-500" : "text-black"
                                  }`}
                                >
                                  {player.name}
                                </span>
                                {player.isRestricted && (
                                  <LockIcon className="h-3 w-3 text-neutral-500 shrink-0" />
                                )}
                              </div>
                              <p className="text-xs font-bold text-neutral-600 truncate">
                                {player.username ? `@${player.username}` : "Guest"}
                                {!player.isRestricted && player.rating !== null
                                  ? ` · ${formatDupr(player.rating)}`
                                  : ""}
                                {isSessionImport && player.alreadyInGroup && !alreadyImported
                                  ? " · In group"
                                  : ""}
                              </p>
                            </div>
                          </label>
                          {alreadyImported && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-neutral-500 shrink-0">
                              <span>{isSessionImport ? "In Session" : "In Roster"}</span>
                              <CheckIcon className="h-3 w-3" />
                            </span>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </>
          )}

          <ImportError error={error} groupId={groupId} />

          <button
            type="button"
            disabled={selectedSourcePlayerIds.size === 0 || isImporting}
            onClick={onConfirm}
            data-testid="confirm-group-import-button"
            className={IMPORT_PRIMARY_BUTTON_CLASS}
          >
            {isImporting
              ? "Importing..."
              : `Import ${selectedSourcePlayerIds.size} ${
                  selectedSourcePlayerIds.size === 1 ? "Player" : "Players"
                }`}
          </button>
        </>
      )}
    </div>
  );
}
