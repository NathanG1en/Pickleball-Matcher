"use client";

import { useCallback, useMemo, useState } from "react";
import {
  getImportableGroupPlayersAction,
  listImportableGroupsAction,
  type ImportableGroupPlayer,
  type ImportableGroupSummary,
} from "@/app/actions/players";

export interface ImportFromGroupOptions {
  readonly groupId: string;
  readonly isAlreadyImported: (player: ImportableGroupPlayer) => boolean;
  readonly setError: (message: string | null) => void;
  readonly reportActionError: (message: string) => Promise<void>;
}

/** The "From Group" mode: the viewer's other groups, the chosen group's roster, and who is ticked (#291). */
export function useImportFromGroup({ groupId, isAlreadyImported, setError, reportActionError }: ImportFromGroupOptions) {
  const [importableGroups, setImportableGroups] = useState<readonly ImportableGroupSummary[] | null>(null);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [selectedSourceGroupId, setSelectedSourceGroupId] = useState<string>("");
  const [sourceGroupPlayers, setSourceGroupPlayers] = useState<readonly ImportableGroupPlayer[]>([]);
  const [loadingSourcePlayers, setLoadingSourcePlayers] = useState(false);
  const [selectedSourcePlayerIds, setSelectedSourcePlayerIds] = useState<ReadonlySet<string>>(new Set());
  const [groupPlayerSearch, setGroupPlayerSearch] = useState("");

  const loadImportableGroups = useCallback(async () => {
    if (importableGroups !== null || loadingGroups) return;
    setLoadingGroups(true);
    setError(null);
    try {
      const res = await listImportableGroupsAction(groupId);
      if (res.ok) {
        setImportableGroups(res.data);
      } else {
        await reportActionError(res.error);
        setImportableGroups([]);
      }
    } catch {
      setError("Failed to load your groups.");
      setImportableGroups([]);
    } finally {
      setLoadingGroups(false);
    }
  }, [groupId, reportActionError, setError, importableGroups, loadingGroups]);

  // Load players when a source group is selected
  const selectSourceGroup = useCallback(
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
                .filter((p) => !isAlreadyImported(p))
                .map((p) => p.sourcePlayerId),
            ),
          );
        } else {
          await reportActionError(res.error);
        }
      } catch {
        setError("Failed to load players from that group.");
      } finally {
        setLoadingSourcePlayers(false);
      }
    },
    [groupId, reportActionError, setError, isAlreadyImported],
  );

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
    () => sourceGroupPlayers.filter((p) => !isAlreadyImported(p)),
    [sourceGroupPlayers, isAlreadyImported],
  );

  return {
    importableGroups,
    loadingGroups,
    selectedSourceGroupId,
    sourceGroupPlayers,
    loadingSourcePlayers,
    selectedSourcePlayerIds,
    groupPlayerSearch,
    filteredSourcePlayers,
    selectableSourcePlayers,
    isAlreadyImported,
    loadImportableGroups,
    selectSourceGroup,
    setGroupPlayerSearch,
    togglePlayer: (sourcePlayerId: string) => {
      setSelectedSourcePlayerIds((prev) => {
        const next = new Set(prev);
        if (next.has(sourcePlayerId)) {
          next.delete(sourcePlayerId);
        } else {
          next.add(sourcePlayerId);
        }
        return next;
      });
    },
    toggleAll: () => {
      if (selectedSourcePlayerIds.size === selectableSourcePlayers.length) {
        setSelectedSourcePlayerIds(new Set());
      } else {
        setSelectedSourcePlayerIds(new Set(selectableSourcePlayers.map((p) => p.sourcePlayerId)));
      }
    },
    /** The ticked players not already here, in roster order. */
    playersToImport: () =>
      sourceGroupPlayers.filter((p) => !isAlreadyImported(p) && selectedSourcePlayerIds.has(p.sourcePlayerId)),
    /** Clears the chosen group after a successful import. */
    clear: () => {
      setSelectedSourceGroupId("");
      setSourceGroupPlayers([]);
      setSelectedSourcePlayerIds(new Set());
    },
  };
}

export type ImportFromGroup = ReturnType<typeof useImportFromGroup>;
