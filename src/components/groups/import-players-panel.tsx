"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { checkSessionAndRedirectIfSignedOut } from "@/lib/auth/client-session-guard";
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
  readonly existingGroupMatch?: boolean;
  readonly reusesExistingGuest?: boolean;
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
  readonly sessionId?: string;
  readonly existingPlayers: readonly PlayerRecord[];
  readonly sessionPlayerIds?: ReadonlySet<string>;
  readonly onImported: (addedPlayers: readonly PlayerRecord[], summaryMessage: string) => void;
}

export function ImportPlayersPanel({
  groupId,
  sessionId,
  existingPlayers,
  sessionPlayerIds,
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

  const isSessionImport = Boolean(sessionId);

  const existingAccountIds = useMemo(
    () => new Set(existingPlayers.map((p) => p.accountId).filter(Boolean) as string[]),
    [existingPlayers],
  );

  const existingGuestByNameKey = useMemo(() => {
    const map = new Map<string, PlayerRecord>();
    for (const p of existingPlayers) {
      if (!p.accountId) {
        const key = normalizePlayerNameKey(p.name);
        if (key && !map.has(key)) map.set(key, p);
      }
    }
    return map;
  }, [existingPlayers]);

  const existingMemberByNameKey = useMemo(() => {
    const map = new Map<string, PlayerRecord>();
    for (const p of existingPlayers) {
      if (p.accountId) {
        const key = normalizePlayerNameKey(p.name);
        if (key && !map.has(key)) map.set(key, p);
      }
    }
    return map;
  }, [existingPlayers]);

  const sessionAccountIds = useMemo(() => {
    if (!sessionPlayerIds) return new Set<string>();
    const set = new Set<string>();
    for (const p of existingPlayers) {
      if (p.accountId && sessionPlayerIds.has(p.id)) {
        set.add(p.accountId);
      }
    }
    return set;
  }, [existingPlayers, sessionPlayerIds]);

  const sessionGuestNameKeys = useMemo(() => {
    if (!sessionPlayerIds) return new Set<string>();
    const set = new Set<string>();
    for (const p of existingPlayers) {
      if (!p.accountId && sessionPlayerIds.has(p.id)) {
        const key = normalizePlayerNameKey(p.name);
        if (key) set.add(key);
      }
    }
    return set;
  }, [existingPlayers, sessionPlayerIds]);

  const handleActionError = useCallback(async (message: string) => {
    if (message === "Not authorized") {
      const redirected = await checkSessionAndRedirectIfSignedOut();
      if (redirected) return;
    }
    setError(message);
  }, []);

  const loadImportableGroups = useCallback(async () => {
    if (importableGroups !== null || loadingGroups) return;
    setLoadingGroups(true);
    setError(null);
    try {
      const res = await listImportableGroupsAction(groupId);
      if (res.ok) {
        setImportableGroups(res.data);
      } else {
        await handleActionError(res.error);
        setImportableGroups([]);
      }
    } catch {
      setError("Failed to load your groups.");
      setImportableGroups([]);
    } finally {
      setLoadingGroups(false);
    }
  }, [groupId, handleActionError, importableGroups, loadingGroups]);

  const isSourcePlayerAlreadyImported = useCallback(
    (p: ImportableGroupPlayer): boolean => {
      if (!isSessionImport) return p.alreadyInGroup;
      if (p.accountId) return sessionAccountIds.has(p.accountId);
      return sessionGuestNameKeys.has(normalizePlayerNameKey(p.name));
    },
    [isSessionImport, sessionAccountIds, sessionGuestNameKeys],
  );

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
          // Pre-select all players not already in the target group (or session)
          setSelectedSourcePlayerIds(
            new Set(
              res.data
                .filter((p) => !isSourcePlayerAlreadyImported(p))
                .map((p) => p.sourcePlayerId),
            ),
          );
        } else {
          await handleActionError(res.error);
        }
      } catch {
        setError("Failed to load players from that group.");
      } finally {
        setLoadingSourcePlayers(false);
      }
    },
    [groupId, handleActionError, isSourcePlayerAlreadyImported],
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
            await handleActionError(res.error);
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

            const inGroup = resolved.alreadyInGroup || existingAccountIds.has(resolved.accountId);
            if (isSessionImport) {
              if (sessionAccountIds.has(resolved.accountId)) {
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
                  statusMessage: "Already in session",
                  selected: false,
                };
              }
            } else if (inGroup) {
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
              statusMessage: isSessionImport && inGroup ? "In group · will check in" : null,
              existingGroupMatch: isSessionImport && inGroup,
              selected: true,
            };
          }

          const nameKey = normalizePlayerNameKey(row.name);
          const existingGuest = existingGuestByNameKey.get(nameKey);
          const existingMember = existingMemberByNameKey.get(nameKey);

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

          if (existingGuest) {
            if (isSessionImport) {
              if (sessionGuestNameKeys.has(nameKey)) {
                return {
                  id: row.id,
                  kind: "guest",
                  accountId: null,
                  username: null,
                  name: existingGuest.name,
                  rating: eloToDupr(existingGuest.rating),
                  gender: existingGuest.gender ?? null,
                  isRestricted: false,
                  status: "already_in_roster",
                  statusMessage: "Already in session",
                  existingGroupMatch: true,
                  reusesExistingGuest: true,
                  selected: false,
                };
              }
              seenGuestKeys.add(nameKey);
              return {
                id: row.id,
                kind: "guest",
                accountId: null,
                username: null,
                name: existingGuest.name,
                rating: eloToDupr(existingGuest.rating),
                gender: existingGuest.gender ?? null,
                isRestricted: false,
                status: "ready",
                statusMessage: "Guest already in group · will check in",
                existingGroupMatch: true,
                reusesExistingGuest: true,
                selected: true,
              };
            }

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
              statusMessage: "Guest already in group",
              existingGroupMatch: true,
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
            statusMessage: existingMember ? "Same name as group member" : null,
            existingGroupMatch: Boolean(existingMember),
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
    [
      defaultGender,
      defaultRating,
      existingAccountIds,
      existingGuestByNameKey,
      existingMemberByNameKey,
      groupId,
      handleActionError,
      isSessionImport,
      sessionAccountIds,
      sessionGuestNameKeys,
    ],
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

      const res = await importPlayersAction({
        groupId,
        ...(sessionId ? { sessionId } : {}),
        entries,
      });
      if (res.ok) {
        const { addedPlayers, addedCount, skippedCount } = res.data;
        const msg =
          addedCount === 0
            ? isSessionImport
              ? "All selected players are already in this session."
              : "All selected players are already on the roster."
            : skippedCount > 0
              ? isSessionImport
                ? `Added ${addedCount} ${addedCount === 1 ? "player" : "players"} to session (${skippedCount} skipped).`
                : `Imported ${addedCount} ${addedCount === 1 ? "player" : "players"} (${skippedCount} skipped).`
              : isSessionImport
                ? `Added ${addedCount} ${addedCount === 1 ? "player" : "players"} to session.`
                : `Imported ${addedCount} ${addedCount === 1 ? "player" : "players"}.`;
        setPasteText("");
        setPreviewRows(null);
        setCsvFileName(null);
        onImported(addedPlayers, msg);
      } else {
        await handleActionError(res.error);
      }
    } catch {
      setError("Failed to import players.");
    } finally {
      setIsImporting(false);
    }
  };

  const handleConfirmGroupImport = async () => {
    const selectedPlayers = sourceGroupPlayers.filter(
      (p) => !isSourcePlayerAlreadyImported(p) && selectedSourcePlayerIds.has(p.sourcePlayerId),
    );
    if (selectedPlayers.length === 0) return;

    setIsImporting(true);
    setError(null);
    try {
      const entries = selectedPlayers.map((p) =>
        p.accountId
          ? { kind: "account" as const, accountId: p.accountId }
          : p.guestAccountId
            ? { kind: "guest_account" as const, guestAccountId: p.guestAccountId }
            : {
                kind: "guest" as const,
                name: p.name,
                gender: p.gender,
                initialRating: p.rating ?? 1000,
              },
      );

      const res = await importPlayersAction({
        groupId,
        ...(sessionId ? { sessionId } : {}),
        entries,
      });
      if (res.ok) {
        const { addedPlayers, addedCount, skippedCount } = res.data;
        const msg =
          addedCount === 0
            ? isSessionImport
              ? "All selected players are already in this session."
              : "All selected players are already on the roster."
            : skippedCount > 0
              ? isSessionImport
                ? `Added ${addedCount} ${addedCount === 1 ? "player" : "players"} to session (${skippedCount} skipped).`
                : `Imported ${addedCount} ${addedCount === 1 ? "player" : "players"} (${skippedCount} skipped).`
              : isSessionImport
                ? `Added ${addedCount} ${addedCount === 1 ? "player" : "players"} to session.`
                : `Imported ${addedCount} ${addedCount === 1 ? "player" : "players"}.`;
        setSelectedSourceGroupId("");
        setSourceGroupPlayers([]);
        setSelectedSourcePlayerIds(new Set());
        onImported(addedPlayers, msg);
      } else {
        await handleActionError(res.error);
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
    () => sourceGroupPlayers.filter((p) => !isSourcePlayerAlreadyImported(p)),
    [sourceGroupPlayers, isSourcePlayerAlreadyImported],
  );

  const renderError = () => {
    if (!error) return null;
    if (error === "Not authorized") {
      const loginHref = `/player-login?next=${encodeURIComponent(`/g/${groupId}`)}`;
      return (
        <div
          role="alert"
          data-testid="import-auth-error"
          className="rounded-xl border-2 border-red-600 bg-red-50 px-3 py-2.5 text-xs font-bold text-red-700 flex flex-wrap items-center justify-between gap-2"
        >
          <span>Your session expired. Sign in again to import players.</span>
          <Link
            href={loginHref}
            className="underline underline-offset-2 font-black text-red-900 hover:text-black shrink-0"
          >
            Sign in →
          </Link>
        </div>
      );
    }
    return (
      <p role="alert" className="text-xs font-bold text-red-600">
        {error}
      </p>
    );
  };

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
                          setPreviewRows((prev) =>
                            prev
                              ? prev.map((item) =>
                                  item.id === row.id ? { ...item, rating: nextVal } : item,
                                )
                              : null,
                          );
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
                          setPreviewRows((prev) =>
                            prev
                              ? prev.map((item) =>
                                  item.id === row.id ? { ...item, gender: nextGender } : item,
                                )
                              : null,
                          );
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

        {renderError()}

        <button
          type="button"
          disabled={readyCount === 0 || isImporting}
          onClick={handleConfirmPreviewImport}
          data-testid="confirm-import-players-button"
          className="w-full py-3 px-4 rounded-xl border-2 border-black bg-accent text-black hover:bg-accent-hover text-sm sm:text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 cursor-pointer transition-colors"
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
              placeholder={QUICK_PASTE_EXAMPLE}
              className="w-full rounded-xl border-2 border-black bg-white px-3 py-2.5 text-sm font-bold text-black placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-black resize-y"
            />
            <p className="text-[11px] font-bold text-neutral-600">
              One player per line. Optional rating (2.0–8.0), gender (M/F), or @username.
            </p>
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

          {renderError()}

          <button
            type="button"
            disabled={!pasteText.trim() || isParsing}
            onClick={handlePreviewPaste}
            data-testid="preview-paste-import-button"
            className="w-full py-3 px-4 rounded-xl border-2 border-black bg-accent text-black hover:bg-accent-hover text-sm sm:text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 cursor-pointer transition-colors"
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
                          className="flex-1 min-w-0 rounded-lg border-2 border-black bg-white px-2.5 py-1.5 text-xs font-bold text-black placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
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
                          const alreadyImported = isSourcePlayerAlreadyImported(player);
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

              {renderError()}

              <button
                type="button"
                disabled={selectedSourcePlayerIds.size === 0 || isImporting}
                onClick={handleConfirmGroupImport}
                data-testid="confirm-group-import-button"
                className="w-full py-3 px-4 rounded-xl border-2 border-black bg-accent text-black hover:bg-accent-hover text-sm sm:text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 cursor-pointer transition-colors"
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
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-neutral-700">
              Columns: Name, Username, Rating, Gender
            </p>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              data-testid="download-csv-template-button"
              className="inline-flex items-center gap-1 shrink-0 rounded-lg border-2 border-black bg-white hover:bg-neutral-50 px-2.5 py-1.5 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
            >
              <ArrowDownToLineIcon className="h-3.5 w-3.5" />
              <span>Download template</span>
            </button>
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

          {renderError()}

          <button
            type="button"
            disabled={isParsing}
            onClick={() => fileInputRef.current?.click()}
            data-testid="choose-csv-file-button"
            className="w-full py-3 px-4 rounded-xl border-2 border-black bg-accent text-black hover:bg-accent-hover text-sm sm:text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 cursor-pointer transition-colors"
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
