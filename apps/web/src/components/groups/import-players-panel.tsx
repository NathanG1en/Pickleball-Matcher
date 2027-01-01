"use client";

import { useCallback, useMemo, useState } from "react";
import { checkSessionAndRedirectIfSignedOut } from "@/lib/auth/client-session-guard";
import {
  importPlayersAction,
  resolveImportUsernamesAction,
  type ImportableGroupPlayer,
} from "@/app/actions/players";
import {
  parseCsvText,
  parseQuickPasteList,
  type ParsedImportRow,
} from "@/lib/domain/player-import";
import type { PlayerGender, PlayerRecord } from "@/lib/domain/types";
import {
  buildImportPreviewRows,
  buildImportRosterIndex,
  formatImportResultMessage,
  isAlreadyImported,
  type ImportPreviewRow,
  type ResolvedImportAccount,
} from "@/lib/players/import-preview";
import type { ImportDefaults } from "./import-players/import-shared";
import { ImportPreviewStep } from "./import-players/import-preview-step";
import { ImportPasteMode } from "./import-players/import-paste-mode";
import { ImportGroupMode } from "./import-players/import-group-mode";
import { ImportCsvMode } from "./import-players/import-csv-mode";
import { useImportFromGroup } from "./import-players/use-import-from-group";

type ImportSourceMode = "paste" | "group" | "csv";

type ImportEntry =
  | { readonly kind: "account"; readonly accountId: string }
  | { readonly kind: "guest_account"; readonly guestAccountId: string }
  | { readonly kind: "guest"; readonly name: string; readonly gender: PlayerGender | null; readonly initialRating: number };

const SOURCE_MODES = [
  { id: "paste", label: "Paste List" },
  { id: "group", label: "From Group" },
  { id: "csv", label: "CSV File" },
] as const;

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

  // Shared preview state for Paste & CSV
  const [previewRows, setPreviewRows] = useState<ImportPreviewRow[] | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isImporting, setIsImporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isSessionImport = Boolean(sessionId);
  const rosterIndex = useMemo(
    () => buildImportRosterIndex(existingPlayers, sessionPlayerIds),
    [existingPlayers, sessionPlayerIds],
  );

  const handleActionError = useCallback(async (message: string) => {
    if (message === "Not authorized") {
      const redirected = await checkSessionAndRedirectIfSignedOut();
      if (redirected) return;
    }
    setError(message);
  }, []);

  const isSourcePlayerAlreadyImported = useCallback(
    (p: ImportableGroupPlayer) => isAlreadyImported(p, rosterIndex, isSessionImport),
    [rosterIndex, isSessionImport],
  );

  const fromGroup = useImportFromGroup({
    groupId,
    isAlreadyImported: isSourcePlayerAlreadyImported,
    setError,
    reportActionError: handleActionError,
  });

  const defaults: ImportDefaults = {
    rating: defaultRating,
    gender: defaultGender,
    setRating: setDefaultRating,
    setGender: setDefaultGender,
  };

  const buildPreviewFromParsedRows = async (parsedRows: readonly ParsedImportRow[]) => {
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

      let resolvedMap: Readonly<Record<string, ResolvedImportAccount | null>> = {};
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

      const fallbackGender: PlayerGender | null =
        defaultGender === "male" || defaultGender === "female" ? defaultGender : null;
      setPreviewRows(buildImportPreviewRows(parsedRows, resolvedMap, {
        index: rosterIndex,
        isSessionImport,
        fallbackRating: Number(defaultRating) || 3.5,
        fallbackGender,
      }));
    } catch {
      setError("Failed to prepare import preview.");
    } finally {
      setIsParsing(false);
    }
  };

  const handleCsvFile = async (file: File) => {
    setCsvFileName(file.name);
    setError(null);
    try {
      const content = await file.text();
      await buildPreviewFromParsedRows(parseCsvText(content));
    } catch {
      setError("Could not read that file. Make sure it is a valid CSV or text file.");
    }
  };

  const runImport = async (
    entries: readonly ImportEntry[],
    onDone: () => void,
    failureMessage: string,
  ) => {
    setIsImporting(true);
    setError(null);
    try {
      const res = await importPlayersAction({
        groupId,
        ...(sessionId ? { sessionId } : {}),
        entries,
      });
      if (res.ok) {
        const { addedPlayers, addedCount, skippedCount } = res.data;
        onDone();
        onImported(addedPlayers, formatImportResultMessage(addedCount, skippedCount, isSessionImport));
      } else {
        await handleActionError(res.error);
      }
    } catch {
      setError(failureMessage);
    } finally {
      setIsImporting(false);
    }
  };

  const handleConfirmPreviewImport = async () => {
    if (!previewRows) return;
    const selectedRows = previewRows.filter((r) => r.status === "ready" && r.selected);
    if (selectedRows.length === 0) return;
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
    await runImport(entries, () => {
      setPasteText("");
      setPreviewRows(null);
      setCsvFileName(null);
    }, "Failed to import players.");
  };

  const handleConfirmGroupImport = async () => {
    const selectedPlayers = fromGroup.playersToImport();
    if (selectedPlayers.length === 0) return;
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
    await runImport(entries, fromGroup.clear, "Failed to import players from group.");
  };

  // Preview step (shared by Paste List & CSV File)
  if (previewRows !== null) {
    return (
      <ImportPreviewStep
        rows={previewRows}
        groupId={groupId}
        error={error}
        isImporting={isImporting}
        onBack={() => {
          setPreviewRows(null);
          setError(null);
        }}
        onUpdateRow={(id, patch) =>
          setPreviewRows((prev) =>
            prev ? prev.map((item) => (item.id === id ? { ...item, ...patch(item) } : item)) : null,
          )
        }
        onConfirm={handleConfirmPreviewImport}
      />
    );
  }

  return (
    <div className="space-y-3.5" data-testid="import-players-panel">
      {/* Sub-mode switcher: Paste List | From Group | CSV File */}
      <div className="grid grid-cols-3 gap-1 p-1 bg-neutral-100 border-2 border-black rounded-xl">
        {SOURCE_MODES.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setSourceMode(tab.id);
              setError(null);
              if (tab.id === "group") {
                void fromGroup.loadImportableGroups();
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

      {sourceMode === "paste" && (
        <ImportPasteMode
          pasteText={pasteText}
          onPasteTextChange={(value) => {
            setPasteText(value);
            if (error) setError(null);
          }}
          defaults={defaults}
          groupId={groupId}
          error={error}
          isParsing={isParsing}
          onPreview={() => buildPreviewFromParsedRows(parseQuickPasteList(pasteText))}
        />
      )}

      {sourceMode === "group" && (
        <ImportGroupMode
          fromGroup={fromGroup}
          groupId={groupId}
          isSessionImport={isSessionImport}
          error={error}
          isImporting={isImporting}
          onConfirm={handleConfirmGroupImport}
        />
      )}

      {sourceMode === "csv" && (
        <ImportCsvMode
          defaults={defaults}
          csvFileName={csvFileName}
          groupId={groupId}
          error={error}
          isParsing={isParsing}
          onFileChosen={handleCsvFile}
        />
      )}
    </div>
  );
}
