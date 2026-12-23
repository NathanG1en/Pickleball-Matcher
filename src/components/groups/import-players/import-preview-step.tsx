"use client";

import { ChevronLeftIcon } from "@/components/ui/icons";
import { formatDuprValue } from "@/lib/domain/rating-display";
import type { PlayerGender } from "@/lib/domain/types";
import type { ImportPreviewRow } from "@/lib/players/import-preview";
import { IMPORT_PRIMARY_BUTTON_CLASS, ImportError, RATING_OPTIONS } from "./import-shared";

/** The checked list of pasted or uploaded players, before they are imported. */
export function ImportPreviewStep({
  rows,
  groupId,
  error,
  isImporting,
  onBack,
  onUpdateRow,
  onConfirm,
}: {
  rows: readonly ImportPreviewRow[];
  groupId: string;
  error: string | null;
  isImporting: boolean;
  onBack: () => void;
  /** Applies a change to one row, worked out from the row as it stands. */
  onUpdateRow: (id: string, patch: (row: ImportPreviewRow) => Partial<Pick<ImportPreviewRow, "selected" | "rating" | "gender">>) => void;
  onConfirm: () => void;
}) {
  const readyCount = rows.filter((r) => r.status === "ready" && r.selected).length;
  const duplicateCount = rows.filter(
    (r) => r.status === "already_in_roster" || r.status === "duplicate_in_list",
  ).length;
  const invalidCount = rows.filter((r) => r.status === "invalid").length;

  return (
    <div className="space-y-3" data-testid="import-preview-step">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1 text-xs font-black text-black hover:underline cursor-pointer"
        >
          <ChevronLeftIcon className="h-3.5 w-3.5" />
          <span>Back</span>
        </button>
        <p className="text-xs font-bold text-neutral-700">
          {readyCount} ready
          {duplicateCount > 0 ? ` · ${duplicateCount} skipped` : ""}
          {invalidCount > 0 ? ` · ${invalidCount} invalid` : ""}
        </p>
      </div>

      <ul className="rounded-xl border-2 border-black bg-white divide-y divide-neutral-200 max-h-64 overflow-y-auto">
        {rows.map((row) => {
          const isReady = row.status === "ready";
          return (
            <li
              key={row.id}
              className={`px-3 py-2.5 flex items-start gap-2.5 ${
                isReady ? "bg-white" : "bg-neutral-50"
              }`}
            >
              <input
                type="checkbox"
                checked={row.selected}
                disabled={!isReady || isImporting}
                onChange={() => onUpdateRow(row.id, (item) => ({ selected: !item.selected }))}
                aria-label={`Include ${row.name}`}
                className="mt-1 h-4 w-4 rounded border-2 border-black accent-black shrink-0 cursor-pointer disabled:cursor-not-allowed"
              />
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-black truncate ${
                        isReady ? "text-black" : "text-neutral-500"
                      }`}
                    >
                      {row.name}
                    </p>
                    {row.username && (
                      <p className="text-xs font-bold text-neutral-600 truncate">
                        @{row.username}
                        {row.kind === "account" && row.accountId && !row.isRestricted
                          ? ` · ${formatDuprValue(row.rating)}`
                          : ""}
                        {row.isRestricted ? " · Private" : ""}
                      </p>
                    )}
                  </div>
                  {row.statusMessage && (
                    <span
                      data-testid={row.existingGroupMatch ? `import-group-match-${row.id}` : undefined}
                      className={`text-[11px] font-bold shrink-0 ${
                        row.status === "invalid"
                          ? "text-red-600"
                          : row.existingGroupMatch
                            ? "text-amber-700"
                            : "text-neutral-500"
                      }`}
                    >
                      {row.statusMessage}
                    </span>
                  )}
                </div>

                {isReady && row.kind === "guest" && !row.reusesExistingGuest && (
                  <div className="flex items-center gap-2">
                    <select
                      aria-label={`Rating for ${row.name}`}
                      value={String(row.rating)}
                      onChange={(e) => {
                        const nextVal = Number(e.target.value);
                        onUpdateRow(row.id, () => ({ rating: nextVal }));
                      }}
                      className="rounded-lg border border-black bg-white px-2 py-1 text-xs font-bold text-black focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
                    >
                      {!RATING_OPTIONS.some((opt) => Number(opt.value) === row.rating) && (
                        <option value={String(row.rating)}>{formatDuprValue(row.rating)}</option>
                      )}
                      {RATING_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <select
                      aria-label={`Gender for ${row.name}`}
                      value={row.gender ?? ""}
                      onChange={(e) => {
                        const val = e.target.value;
                        const nextGender: PlayerGender | null =
                          val === "male" || val === "female" ? val : null;
                        onUpdateRow(row.id, () => ({ gender: nextGender }));
                      }}
                      className="rounded-lg border border-black bg-white px-2 py-1 text-xs font-bold text-black focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
                    >
                      <option value="">Gender: —</option>
                      <option value="male">Male</option>
                      <option value="female">Female</option>
                    </select>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>

      <ImportError error={error} groupId={groupId} />

      <button
        type="button"
        disabled={readyCount === 0 || isImporting}
        onClick={onConfirm}
        data-testid="confirm-import-players-button"
        className={IMPORT_PRIMARY_BUTTON_CLASS}
      >
        {isImporting
          ? "Importing..."
          : `Import ${readyCount} ${readyCount === 1 ? "Player" : "Players"}`}
      </button>
    </div>
  );
}
