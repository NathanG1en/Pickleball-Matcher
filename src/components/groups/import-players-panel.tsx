"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import {
  getImportableGroupPlayersAction,
  importPlayersAction,
  listImportableGroupsAction,
  resolveImportUsernamesAction,
  type ImportableGroupPlayer,
  type ImportableGroupSummary,
} from "@/app/actions/players";
import {
  CSV_TEMPLATE_CONTENT,
  normalizePlayerNameKey,
  parseCsvText,
  parseQuickPasteList,
  QUICK_PASTE_EXAMPLE,
  type ParsedImportRow,
} from "@/lib/domain/player-import";
import { DUPR_PRESETS, eloToDupr, formatDupr, formatDuprValue } from "@/lib/domain/rating-display";
import type { PlayerGender, PlayerRecord } from "@/lib/domain/types";
import { CustomDropdown } from "@/components/ui";
import {
  ArrowDownToLineIcon,
  CheckIcon,
  ChevronLeftIcon,
  LockIcon,
  UsersIcon,
} from "@/components/ui/icons";

type ImportSourceMode = "paste" | "group" | "csv";

interface PreviewRow {
  readonly id: string;
  readonly kind: "account" | "guest";
  readonly accountId: string | null;
  readonly username: string | null;
  readonly name: string;
  readonly rating: number;
  readonly gender: PlayerGender | null;
  readonly isRestricted: boolean;
  readonly status: "ready" | "already_in_roster" | "duplicate_in_list" | "invalid";
  readonly statusMessage: string | null;
  readonly selected: boolean;
}

const RATING_OPTIONS = [
  ...DUPR_PRESETS,
  5.0,
  5.5,
].map((val) => ({
  value: String(val),
  label: `${val.toFixed(1)}`,
}));

const GENDER_OPTIONS = [
  { value: "", label: "Unspecified" },
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

export interface ImportPlayersPanelProps {
  readonly groupId: string;
  readonly existingPlayers: readonly PlayerRecord[];
  readonly onImported: (addedPlayers: readonly PlayerRecord[], summaryMessage: string) => void;
}

export function ImportPlayersPanel({
  groupId,
  existingPlayers,
  onImported,
}: ImportPlayersPanelProps) {
  const [sourceMode, setSourceMode] = useState<ImportSourceMode>("paste");
  const [pasteText, setPasteText] = useState("");
  const [defaultRating, setDefaultRating] = useState<string>("3.5");
  const [defaultGender, setDefaultGender] = useState<string>("");
  const [csvFileName, setCsvFileName] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Shared preview state for Paste & CSV
  const [previewRows, setPreviewRows] = useState<PreviewRow[] | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Import from Another Group state
  const [importableGroups, setImportableGroups] = useState<readonly ImportableGroupSummary[] | null>(null);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [selectedSourceGroupId, setSelectedSourceGroupId] = useState<string>("");
  const [sourceGroupPlayers, setSourceGroupPlayers] = useState<readonly ImportableGroupPlayer[]>([]);
  const [loadingSourcePlayers, setLoadingSourcePlayers] = useState(false);
  const [selectedSourcePlayerIds, setSelectedSourcePlayerIds] = useState<ReadonlySet<string>>(new Set());
  const [groupPlayerSearch, setGroupPlayerSearch] = useState("");

  const existingAccountIds = useMemo(
    () => new Set(existingPlayers.map((p) => p.accountId).filter(Boolean) as string[]),
    [existingPlayers],
  );

  const existingGuestNameKeys = useMemo(
    () => new Set(existingPlayers.filter((p) => !p.accountId).map((p) => normalizePlayerNameKey(p.name))),
    [existingPlayers],
  );

  const loadImportableGroups = useCallback(async () => {
    if (importableGroups !== null || loadingGroups) return;
    setLoadingGroups(true);
    setError(null);
    try {
      const res = await listImportableGroupsAction(groupId);
      if (res.ok) {
        setImportableGroups(res.data);
      } else {
        setError(res.error);
        setImportableGroups([]);
      }
    } catch {
      setError("Failed to load your groups.");
      setImportableGroups([]);
    } finally {
      setLoadingGroups(false);
    }
  }, [groupId, importableGroups, loadingGroups]);

  // Load players when a source group is selected
  const handleSelectSourceGroup = useCallback(
    async (nextSourceGroupId: string) => {
      setSelectedSourceGroupId(nextSourceGroupId);
      setSourceGroupPlayers([]);
      setSelectedSourcePlayerIds(new Set());
      setGroupPlayerSearch("");
      setError(null);
      if (!nextSourceGroupId) return;

      setLoadingSourcePlayers(true);
      try {
        const res = await getImportableGroupPlayersAction({
          targetGroupId: groupId,
          sourceGroupId: nextSourceGroupId,
        });
        if (res.ok) {
          setSourceGroupPlayers(res.data);
          // Pre-select all players not already in the target group
          setSelectedSourcePlayerIds(
            new Set(res.data.filter((p) => !p.alreadyInGroup).map((p) => p.sourcePlayerId)),
          );
        } else {
          setError(res.error);
        }
      } catch {
        setError("Failed to load players from that group.");
      } finally {
        setLoadingSourcePlayers(false);
      }
    },
    [groupId],
  );

  const buildPreviewFromParsedRows = useCallback(
    async (parsedRows: readonly ParsedImportRow[]) => {
      if (parsedRows.length === 0) {
        setError("No players found. Enter at least one name or @username.");
        return;
      }

      setIsParsing(true);
      setError(null);
      try {
        const usernamesToResolve = Array.from(
          new Set(
            parsedRows
              .filter((r) => !r.error && r.username)
              .map((r) => r.username as string),
          ),
        );

        let resolvedMap: Readonly<
          Record<
            string,
            {
              username: string;
              accountId: string;
              name: string;
              rating?: number;
              gender?: PlayerGender | null;
              alreadyInGroup: boolean;
              isRestricted: boolean;
            } | null
          >
        > = {};

        if (usernamesToResolve.length > 0) {
          const res = await resolveImportUsernamesAction({
            groupId,
            usernames: usernamesToResolve,
          });
          if (!res.ok) {
            setError(res.error);
            setIsParsing(false);
            return;
          }
          resolvedMap = res.data;
        }

        const fallbackRating = Number(defaultRating) || 3.5;
        const fallbackGender: PlayerGender | null =
          defaultGender === "male" || defaultGender === "female" ? defaultGender : null;

        const seenAccountIds = new Set<string>();
        const seenGuestKeys = new Set<string>();

        const built: PreviewRow[] = parsedRows.map((row) => {
          if (row.error) {
            return {
              id: row.id,
              kind: "guest",
              accountId: null,
              username: row.username,
              name: row.name || (row.username ? `@${row.username}` : row.rawLine),
              rating: row.rating ?? fallbackRating,
              gender: row.gender ?? fallbackGender,
              isRestricted: false,
              status: "invalid",
              statusMessage: row.error,
              selected: false,
            };
          }

          if (row.username) {
            const resolved = resolvedMap[row.username.toLowerCase()];
            if (!resolved) {
              return {
                id: row.id,
                kind: "account",
                accountId: null,
                username: row.username,
                name: row.name || `@${row.username}`,
                rating: row.rating ?? fallbackRating,
                gender: row.gender ?? fallbackGender,
                isRestricted: false,
                status: "invalid",
                statusMessage: `Account @${row.username} not found`,
                selected: false,
              };
            }

            if (resolved.alreadyInGroup || existingAccountIds.has(resolved.accountId)) {
              return {
                id: row.id,
                kind: "account",
                accountId: resolved.accountId,
                username: resolved.username,
                name: resolved.name || `@${resolved.username}`,
                rating: resolved.rating !== undefined ? eloToDupr(resolved.rating) : fallbackRating,
                gender: resolved.gender ?? null,
                isRestricted: resolved.isRestricted,
                status: "already_in_roster",
                statusMessage: "Already on roster",
                selected: false,
              };
            }

            if (seenAccountIds.has(resolved.accountId)) {
              return {
                id: row.id,
                kind: "account",
                accountId: resolved.accountId,
                username: resolved.username,
                name: resolved.name || `@${resolved.username}`,
                rating: resolved.rating !== undefined ? eloToDupr(resolved.rating) : fallbackRating,
                gender: resolved.gender ?? null,
                isRestricted: resolved.isRestricted,
                status: "duplicate_in_list",
                statusMessage: "Duplicate in list",
                selected: false,
              };
            }

            seenAccountIds.add(resolved.accountId);
            return {
              id: row.id,
              kind: "account",
              accountId: resolved.accountId,
              username: resolved.username,
              name: resolved.name || `@${resolved.username}`,
              rating: resolved.rating !== undefined ? eloToDupr(resolved.rating) : fallbackRating,
              gender: resolved.gender ?? null,
              isRestricted: resolved.isRestricted,
              status: "ready",
              statusMessage: null,
              selected: true,
            };
          }

          const nameKey = normalizePlayerNameKey(row.name);
          if (existingGuestNameKeys.has(nameKey)) {
            return {
              id: row.id,
              kind: "guest",
              accountId: null,
              username: null,
              name: row.name,
              rating: row.rating ?? fallbackRating,
              gender: row.gender ?? fallbackGender,
              isRestricted: false,
              status: "already_in_roster",
              statusMessage: "Already on roster",
              selected: false,
            };
          }

          if (seenGuestKeys.has(nameKey)) {
            return {
              id: row.id,
              kind: "guest",
              accountId: null,
              username: null,
              name: row.name,
              rating: row.rating ?? fallbackRating,
              gender: row.gender ?? fallbackGender,
              isRestricted: false,
              status: "duplicate_in_list",
              statusMessage: "Duplicate in list",
              selected: false,
            };
          }

          seenGuestKeys.add(nameKey);
          return {
            id: row.id,
            kind: "guest",
            accountId: null,
            username: null,
            name: row.name,
            rating: row.rating ?? fallbackRating,
            gender: row.gender ?? fallbackGender,
            isRestricted: false,
            status: "ready",
            statusMessage: null,
            selected: true,
          };
        });

        setPreviewRows(built);
      } catch {
        setError("Failed to prepare import preview.");
      } finally {
        setIsParsing(false);
      }
    },
    [defaultGender, defaultRating, existingAccountIds, existingGuestNameKeys, groupId],
  );

  const handlePreviewPaste = async () => {
    const parsed = parseQuickPasteList(pasteText);
    await buildPreviewFromParsedRows(parsed);
  };

  const handleCsvFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setCsvFileName(file.name);
    setError(null);
    try {
      const content = await file.text();
      const parsed = parseCsvText(content);
      await buildPreviewFromParsedRows(parsed);
    } catch {
      setError("Could not read that file. Make sure it is a valid CSV or text file.");
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    }
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([CSV_TEMPLATE_CONTENT], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "players-template.csv";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleConfirmPreviewImport = async () => {
    if (!previewRows) return;
    const selectedRows = previewRows.filter((r) => r.status === "ready" && r.selected);
    if (selectedRows.length === 0) return;

    setIsImporting(true);
    setError(null);
    try {
      const entries = selectedRows.map((row) =>
        row.kind === "account" && row.accountId
          ? { kind: "account" as const, accountId: row.accountId }
          : {
              kind: "guest" as const,
              name: row.name,
              gender: row.gender,
              initialRating: row.rating,
            },
      );

      const res = await importPlayersAction({ groupId, entries });
      if (res.ok) {
        const { addedPlayers, addedCount, skippedCount } = res.data;
        const msg =
          addedCount === 0
            ? "All selected players are already on the roster."
            : skippedCount > 0
              ? `Imported ${addedCount} ${addedCount === 1 ? "player" : "players"} (${skippedCount} skipped).`
              : `Imported ${addedCount} ${addedCount === 1 ? "player" : "players"}.`;
        setPasteText("");
        setPreviewRows(null);
        setCsvFileName(null);
        onImported(addedPlayers, msg);
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to import players.");
    } finally {
      setIsImporting(false);
    }
  };

  const handleConfirmGroupImport = async () => {
    const selectedPlayers = sourceGroupPlayers.filter(
      (p) => !p.alreadyInGroup && selectedSourcePlayerIds.has(p.sourcePlayerId),
    );
    if (selectedPlayers.length === 0) return;

    setIsImporting(true);
    setError(null);
    try {
      const entries = selectedPlayers.map((p) =>
        p.accountId
          ? { kind: "account" as const, accountId: p.accountId }
          : {
              kind: "guest" as const,
              name: p.name,
              gender: p.gender,
              initialRating: p.rating ?? 1000,
            },
      );

      const res = await importPlayersAction({ groupId, entries });
      if (res.ok) {
        const { addedPlayers, addedCount, skippedCount } = res.data;
        const msg =
          addedCount === 0
            ? "All selected players are already on the roster."
            : skippedCount > 0
              ? `Imported ${addedCount} ${addedCount === 1 ? "player" : "players"} (${skippedCount} skipped).`
              : `Imported ${addedCount} ${addedCount === 1 ? "player" : "players"}.`;
        setSelectedSourceGroupId("");
        setSourceGroupPlayers([]);
        setSelectedSourcePlayerIds(new Set());
        onImported(addedPlayers, msg);
      } else {
        setError(res.error);
      }
    } catch {
      setError("Failed to import players from group.");
    } finally {
      setIsImporting(false);
    }
  };

  const filteredSourcePlayers = useMemo(() => {
    const q = groupPlayerSearch.trim().toLowerCase();
    if (!q) return sourceGroupPlayers;
    return sourceGroupPlayers.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.username && p.username.toLowerCase().includes(q)),
    );
  }, [groupPlayerSearch, sourceGroupPlayers]);

  const selectableSourcePlayers = useMemo(
    () => sourceGroupPlayers.filter((p) => !p.alreadyInGroup),
    [sourceGroupPlayers],
  );

  // Preview step (shared by Paste List & CSV File)
  if (previewRows !== null) {
    const readyCount = previewRows.filter((r) => r.status === "ready" && r.selected).length;
    const duplicateCount = previewRows.filter(
      (r) => r.status === "already_in_roster" || r.status === "duplicate_in_list",
    ).length;
    const invalidCount = previewRows.filter((r) => r.status === "invalid").length;

    return (
      <div className="space-y-3" data-testid="import-preview-step">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => {
              setPreviewRows(null);
              setError(null);
            }}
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
          {previewRows.map((row) => {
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
                  onChange={() => {
                    setPreviewRows((prev) =>
                      prev
                        ? prev.map((item) =>
                            item.id === row.id ? { ...item, selected: !item.selected } : item,
                          )
                        : null,
                    );
                  }}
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
                        className={`text-[11px] font-bold shrink-0 ${
                          row.status === "invalid" ? "text-red-600" : "text-neutral-500"
                        }`}
                      >
                        {row.statusMessage}
                      </span>
                    )}
                  </div>

                  {isReady && row.kind === "guest" && (
                    <div className="flex items-center gap-2">
                      <select
                        aria-label={`Rating for ${row.name}`}
                        value={String(row.rating)}
                        onChange={(e) => {
                          const nextVal = Number(e.target.value);
                          setPreviewRows((prev) =>
                            prev
                              ? prev.map((item) =>
                                  item.id === row.id ? { ...item, rating: nextVal } : item,
                                )
                              : null,
                          );
                        }}
                        className="rounded-lg border border-black bg-white px-2 py-1 text-xs font-bold text-black focus:outline-none"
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
                          setPreviewRows((prev) =>
                            prev
                              ? prev.map((item) =>
                                  item.id === row.id ? { ...item, gender: nextGender } : item,
                                )
                              : null,
                          );
                        }}
                        className="rounded-lg border border-black bg-white px-2 py-1 text-xs font-bold text-black focus:outline-none"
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

        {error && (
          <p role="alert" className="text-xs font-bold text-red-600">
            {error}
          </p>
        )}

        <button
          type="button"
          disabled={readyCount === 0 || isImporting}
          onClick={handleConfirmPreviewImport}
          data-testid="confirm-import-players-button"
          className="w-full py-3 px-4 rounded-xl border-2 border-black bg-[#ccff00] text-black hover:bg-[#b8e600] text-sm sm:text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 cursor-pointer transition-colors"
        >
          {isImporting
            ? "Importing..."
            : `Import ${readyCount} ${readyCount === 1 ? "Player" : "Players"}`}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-3.5" data-testid="import-players-panel">
      {/* Sub-mode switcher: Paste List | From Group | CSV File */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 border-2 border-black rounded-xl">
        {(
          [
            { id: "paste", label: "Paste List" },
            { id: "group", label: "From Group" },
            { id: "csv", label: "CSV File" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSourceMode(tab.id);
              setError(null);
              if (tab.id === "group") {
                void loadImportableGroups();
              }
            }}
            data-testid={`import-mode-${tab.id}`}
            className={`px-2 py-1.5 text-xs font-black rounded-lg transition-colors cursor-pointer ${
              sourceMode === tab.id
                ? "bg-white text-black border border-black"
                : "text-neutral-600 hover:text-black"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Mode 1: Quick Paste */}
      {sourceMode === "paste" && (
        <div className="space-y-3">
          {/* Example formatting box */}
          <div className="rounded-xl border-2 border-black bg-[#fef9c3] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-black uppercase tracking-wide text-black">
                Example format
              </p>
              <button
                type="button"
                onClick={() => {
                  setPasteText(QUICK_PASTE_EXAMPLE);
                  setError(null);
                }}
                className="text-[11px] font-black text-black underline underline-offset-2 hover:text-neutral-700 cursor-pointer"
              >
                Try example
              </button>
            </div>
            <p className="text-xs font-bold text-neutral-700 leading-snug">
              One player per line. Add optional rating (2.0–8.0) and gender (M/F), or use{" "}
              <code className="font-mono text-black">@username</code> for registered accounts. Numbered chat lists work too.
            </p>
            <pre
              data-testid="quick-paste-example"
              className="rounded-lg border border-black/20 bg-white px-2.5 py-2 font-mono text-xs font-bold text-black leading-relaxed overflow-x-auto"
            >
              {QUICK_PASTE_EXAMPLE}
            </pre>
          </div>

          <div className="space-y-1">
            <label
              htmlFor="import-paste-textarea"
              className="block text-[11px] font-black uppercase tracking-wide text-neutral-700"
            >
              Player List
            </label>
            <textarea
              id="import-paste-textarea"
              data-testid="import-paste-textarea"
              rows={5}
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value);
                if (error) setError(null);
              }}
              placeholder={"Alex Chen\nMaya Patel, 4.0, F\n@jordan_pb"}
              className="w-full rounded-xl border-2 border-black bg-white px-3 py-2.5 text-sm font-bold text-black placeholder:text-neutral-400 focus:outline-none focus:ring-2 focus:ring-black resize-y"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor="import-default-rating"
                className="block text-[11px] font-black uppercase tracking-wide text-neutral-700"
              >
                Default Rating
              </label>
              <CustomDropdown
                id="import-default-rating"
                ariaLabel="Default Rating"
                value={defaultRating}
                onChange={setDefaultRating}
                options={RATING_OPTIONS}
                sizeVariant="sm"
                className="w-full"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="import-default-gender"
                className="block text-[11px] font-black uppercase tracking-wide text-neutral-700"
              >
                Default Gender
              </label>
              <CustomDropdown
                id="import-default-gender"
                ariaLabel="Default Gender"
                value={defaultGender}
                onChange={setDefaultGender}
                options={GENDER_OPTIONS}
                sizeVariant="sm"
                className="w-full"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs font-bold text-red-600">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={!pasteText.trim() || isParsing}
            onClick={handlePreviewPaste}
            data-testid="preview-paste-import-button"
            className="w-full py-3 px-4 rounded-xl border-2 border-black bg-[#ccff00] text-black hover:bg-[#b8e600] text-sm sm:text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 cursor-pointer transition-colors"
          >
            {isParsing ? "Checking list..." : "Preview Players →"}
          </button>
        </div>
      )}

      {/* Mode 2: Import from Another Group */}
      {sourceMode === "group" && (
        <div className="space-y-3">
          {loadingGroups ? (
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
                  onChange={handleSelectSourceGroup}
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
                  {loadingSourcePlayers ? (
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
                          value={groupPlayerSearch}
                          onChange={(e) => setGroupPlayerSearch(e.target.value)}
                          placeholder="Filter players…"
                          aria-label="Filter players from selected group"
                          className="flex-1 min-w-0 rounded-lg border-2 border-black bg-white px-2.5 py-1.5 text-xs font-bold text-black placeholder:text-neutral-400 focus:outline-none"
                        />
                        {selectableSourcePlayers.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              if (selectedSourcePlayerIds.size === selectableSourcePlayers.length) {
                                setSelectedSourcePlayerIds(new Set());
                              } else {
                                setSelectedSourcePlayerIds(
                                  new Set(selectableSourcePlayers.map((p) => p.sourcePlayerId)),
                                );
                              }
                            }}
                            className="shrink-0 text-xs font-black text-black underline underline-offset-2 hover:text-neutral-700 cursor-pointer"
                          >
                            {selectedSourcePlayerIds.size === selectableSourcePlayers.length
                              ? "Deselect all"
                              : "Select all"}
                          </button>
                        )}
                      </div>

                      <ul className="rounded-xl border-2 border-black bg-white divide-y divide-neutral-200 max-h-56 overflow-y-auto">
                        {filteredSourcePlayers.map((player) => {
                          const checked = selectedSourcePlayerIds.has(player.sourcePlayerId);
                          return (
                            <li
                              key={player.sourcePlayerId}
                              className={`flex items-center justify-between gap-2.5 px-3 py-2 ${
                                player.alreadyInGroup ? "bg-neutral-50" : "bg-white"
                              }`}
                            >
                              <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  disabled={player.alreadyInGroup || isImporting}
                                  onChange={() => {
                                    setSelectedSourcePlayerIds((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(player.sourcePlayerId)) {
                                        next.delete(player.sourcePlayerId);
                                      } else {
                                        next.add(player.sourcePlayerId);
                                      }
                                      return next;
                                    });
                                  }}
                                  className="h-4 w-4 rounded border-2 border-black accent-black shrink-0 cursor-pointer disabled:cursor-not-allowed"
                                />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span
                                      className={`text-sm font-black truncate ${
                                        player.alreadyInGroup ? "text-neutral-500" : "text-black"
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
                                  </p>
                                </div>
                              </label>
                              {player.alreadyInGroup && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-neutral-500 shrink-0">
                                  <span>In Roster</span>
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

              {error && (
                <p role="alert" className="text-xs font-bold text-red-600">
                  {error}
                </p>
              )}

              <button
                type="button"
                disabled={selectedSourcePlayerIds.size === 0 || isImporting}
                onClick={handleConfirmGroupImport}
                data-testid="confirm-group-import-button"
                className="w-full py-3 px-4 rounded-xl border-2 border-black bg-[#ccff00] text-black hover:bg-[#b8e600] text-sm sm:text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 cursor-pointer transition-colors"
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
      )}

      {/* Mode 3: CSV Upload */}
      {sourceMode === "csv" && (
        <div className="space-y-3">
          <div className="rounded-xl border-2 border-black bg-[#fef9c3] p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] font-black uppercase tracking-wide text-black">
                CSV Columns
              </p>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                data-testid="download-csv-template-button"
                className="inline-flex items-center gap-1 text-[11px] font-black text-black underline underline-offset-2 hover:text-neutral-700 cursor-pointer"
              >
                <ArrowDownToLineIcon className="h-3 w-3" />
                <span>Download template</span>
              </button>
            </div>
            <p className="text-xs font-bold text-neutral-700 leading-snug">
              Include a header row with <code className="font-mono text-black">Name</code>, and optional{" "}
              <code className="font-mono text-black">Username</code>,{" "}
              <code className="font-mono text-black">Rating</code>, and{" "}
              <code className="font-mono text-black">Gender</code> columns.
            </p>
            <pre className="rounded-lg border border-black/20 bg-white px-2.5 py-2 font-mono text-xs font-bold text-black leading-relaxed overflow-x-auto">
              {CSV_TEMPLATE_CONTENT}
            </pre>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="space-y-1">
              <label
                htmlFor="csv-default-rating"
                className="block text-[11px] font-black uppercase tracking-wide text-neutral-700"
              >
                Default Rating
              </label>
              <CustomDropdown
                id="csv-default-rating"
                ariaLabel="Default Rating"
                value={defaultRating}
                onChange={setDefaultRating}
                options={RATING_OPTIONS}
                sizeVariant="sm"
                className="w-full"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="csv-default-gender"
                className="block text-[11px] font-black uppercase tracking-wide text-neutral-700"
              >
                Default Gender
              </label>
              <CustomDropdown
                id="csv-default-gender"
                ariaLabel="Default Gender"
                value={defaultGender}
                onChange={setDefaultGender}
                options={GENDER_OPTIONS}
                sizeVariant="sm"
                className="w-full"
              />
            </div>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/plain"
            onChange={handleCsvFileChange}
            data-testid="csv-file-input"
            aria-label="Upload CSV file"
            className="sr-only"
          />

          {error && (
            <p role="alert" className="text-xs font-bold text-red-600">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={isParsing}
            onClick={() => fileInputRef.current?.click()}
            data-testid="choose-csv-file-button"
            className="w-full py-3 px-4 rounded-xl border-2 border-black bg-[#ccff00] text-black hover:bg-[#b8e600] text-sm sm:text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 cursor-pointer transition-colors"
          >
            {isParsing
              ? "Reading file..."
              : csvFileName
                ? `Choose another file (${csvFileName})`
                : "Choose CSV File"}
          </button>
        </div>
      )}
    </div>
  );
}
