import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, Share, StyleSheet, TextInput, View } from "react-native";

import {
  ApiClientError,
  type ImportEntryInput,
  type RosterPlayerSummary,
} from "@relly/api-client";
import { formatDupr, type PlayerGender } from "@relly/core";
import { borders, colors, radii, tints, typography } from "@relly/design-tokens";
import {
  BottomSheet,
  Button,
  CheckIcon,
  LockIcon,
  PlayerAvatar,
  RellyText,
  SearchIcon,
  SegmentedTabs,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

const RATING_PRESETS = [3.0, 3.5, 4.0, 4.5] as const;

/**
 * 1:1 match of `AddPlayerSheet` (`apps/web/src/components/players/add-player-sheet.tsx`):
 * Segmented `[ Find Player | Add Guest ]` tabs, real registered account search (`searchAccounts`)
 * + shared guests from other groups (`sharedGuests`), and Guest form.
 */
export function AddPlayerSheet({
  visible,
  onClose,
  groupId,
  existingAccountIds,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly groupId: string;
  readonly existingAccountIds: ReadonlySet<string>;
}) {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<"search" | "guest">("search");
  const [query, setQuery] = useState("");
  const [addedIds, setAddedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [guestName, setGuestName] = useState("");
  const [guestGender, setGuestGender] = useState<PlayerGender>("male");
  const [guestRating, setGuestRating] = useState(3.5);
  const [error, setError] = useState<string | null>(null);

  const trimmed = query.trim().replace(/^@/, "");
  const searchQuery = useQuery({
    queryKey: ["roster-add-search", groupId, trimmed],
    queryFn: () => api.groups.searchAccounts(groupId, trimmed),
    enabled: visible && mode === "search",
  });

  const sharedGuestsQuery = useQuery({
    queryKey: ["group-shared-guests", groupId],
    queryFn: () => api.groups.sharedGuests(groupId),
    enabled: visible && mode === "guest",
  });

  const addAccountMutation = useMutation({
    mutationFn: (accountId: string) => api.groups.addAccount(groupId, accountId),
    onSuccess: (_res, accountId) => {
      setError(null);
      setAddedIds((prev) => new Set(prev).add(accountId));
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Failed to add player."),
  });

  const addSharedGuestMutation = useMutation({
    mutationFn: (guestAccountId: string) => api.groups.addPlayer(groupId, { guestAccountId }),
    onSuccess: (_res, guestAccountId) => {
      setError(null);
      setAddedIds((prev) => new Set(prev).add(guestAccountId));
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["group-shared-guests", groupId] });
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Failed to add guest."),
  });

  const addGuestMutation = useMutation({
    mutationFn: () =>
      api.groups.addPlayer(groupId, {
        name: guestName.trim(),
        gender: guestGender,
        initialRating: guestRating,
      }),
    onSuccess: () => {
      setError(null);
      setGuestName("");
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      onClose();
    },
    onError: (err) => setError(err instanceof ApiClientError ? err.message : "Failed to add guest."),
  });

  const results = searchQuery.data?.players ?? [];
  const sharedGuests = sharedGuestsQuery.data?.guests ?? [];

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="ADD PLAYER"
      footer={
        mode === "guest" ? (
          <Button
            label="Add Guest to Roster"
            size="lg"
            loading={addGuestMutation.isPending}
            disabled={!guestName.trim()}
            onPress={() => addGuestMutation.mutate()}
          />
        ) : undefined
      }
    >
      <SegmentedTabs
        value={mode}
        onChange={(next) => {
          setMode(next);
          setError(null);
        }}
        options={[
          { value: "search", label: "Find Player" },
          { value: "guest", label: "Add Guest" },
        ]}
      />

      {error ? (
        <View style={styles.errorBox}>
          <RellyText variant="bold" style={styles.errorText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      {mode === "search" ? (
        <View style={styles.stack}>
          <View style={styles.searchBox}>
            <SearchIcon size={16} color={colors.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search name or @username..."
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.searchInput}
            />
          </View>

          {searchQuery.isLoading ? (
            <RellyText variant="body" style={styles.helperCopy}>
              Searching…
            </RellyText>
          ) : results.length === 0 ? (
            <View style={styles.emptySearchBox}>
              <RellyText variant="bold" style={styles.rowTitle}>
                No players found
              </RellyText>
              <RellyText variant="body" style={styles.helperCopy}>
                Switch to “Add Guest” to add someone without an account.
              </RellyText>
            </View>
          ) : (
            <View style={styles.borderedList}>
              {results.slice(0, 10).map((p, idx) => {
                const alreadyIn = p.alreadyInGroup || existingAccountIds.has(p.accountId);
                const justAdded = addedIds.has(p.accountId);
                return (
                  <View key={p.accountId} style={[styles.searchRow, idx > 0 && styles.rowBorder]}>
                    <PlayerAvatar name={p.name} size={36} />
                    <View style={styles.flex}>
                      <View style={styles.nameInline}>
                        <RellyText variant="extrabold" style={styles.rowTitle} numberOfLines={1}>
                          {p.name}
                        </RellyText>
                        {p.isRestricted ? <LockIcon size={12} color={colors.mutedStrong} /> : null}
                      </View>
                      <RellyText variant="mono" style={styles.rowMeta} numberOfLines={1}>
                        @{p.username}
                        {!p.isRestricted && p.rating !== null ? ` · ${formatDupr(p.rating)}` : ""}
                      </RellyText>
                    </View>
                    {alreadyIn || justAdded ? (
                      <View style={styles.addedPill}>
                        <RellyText variant="bold" style={styles.addedPillText}>
                          {justAdded ? "✓ Added" : "In Group ✓"}
                        </RellyText>
                      </View>
                    ) : (
                      <Pressable
                        disabled={addAccountMutation.isPending}
                        onPress={() => addAccountMutation.mutate(p.accountId)}
                      >
                        {({ pressed }) => (
                          <View
                            style={[
                              styles.addBtn,
                              {
                                boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                                transform: pressed
                                  ? [{ translateX: 1 }, { translateY: 1 }]
                                  : [{ translateX: 0 }, { translateY: 0 }],
                              },
                            ]}
                          >
                            <RellyText variant="extrabold" style={styles.addBtnText}>
                              + Add
                            </RellyText>
                          </View>
                        )}
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
          )}
        </View>
      ) : (
        <View style={styles.stack}>
          <TextField
            label="Guest Name"
            value={guestName}
            onChangeText={setGuestName}
            placeholder="e.g. Jordan"
          />

          <View style={styles.fieldGroup}>
            <RellyText variant="bold" style={styles.fieldLabel}>
              Gender
            </RellyText>
            <View style={styles.chipRow}>
              {(["male", "female"] as const).map((g) => (
                <Pressable key={g} style={styles.flex} onPress={() => setGuestGender(g)}>
                  <View style={[styles.choiceChip, guestGender === g && styles.choiceChipActive]}>
                    <RellyText
                      variant="bold"
                      style={[
                        styles.choiceChipText,
                        guestGender === g && styles.choiceChipTextActive,
                      ]}
                    >
                      {g === "male" ? "Male" : "Female"}
                    </RellyText>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <View style={styles.ratingHeader}>
              <RellyText variant="bold" style={styles.fieldLabel}>
                Starting Rating (DUPR)
              </RellyText>
              <RellyText variant="mono" style={styles.ratingVal}>
                {guestRating.toFixed(1)}
              </RellyText>
            </View>
            <View style={styles.chipRow}>
              {RATING_PRESETS.map((r) => (
                <Pressable key={r} style={styles.flex} onPress={() => setGuestRating(r)}>
                  <View style={[styles.choiceChip, guestRating === r && styles.choiceChipActive]}>
                    <RellyText
                      variant="mono"
                      style={[
                        styles.choiceChipText,
                        guestRating === r && styles.choiceChipTextActive,
                      ]}
                    >
                      {r.toFixed(1)}
                    </RellyText>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>

          {sharedGuests.length > 0 ? (
            <View style={styles.fieldGroup}>
              <RellyText variant="bold" style={styles.fieldLabel}>
                Guests from your other groups
              </RellyText>
              <View style={styles.borderedList}>
                {sharedGuests.slice(0, 6).map((g, idx) => {
                  const added = addedIds.has(g.guestAccountId);
                  return (
                    <View
                      key={g.guestAccountId}
                      style={[styles.searchRow, idx > 0 && styles.rowBorder]}
                    >
                      <View style={styles.flex}>
                        <RellyText variant="extrabold" style={styles.rowTitle}>
                          {g.name}
                        </RellyText>
                        <RellyText variant="bold" style={styles.rowMeta}>
                          {g.sourceGroupName} · {formatDupr(g.rating)}
                        </RellyText>
                      </View>
                      {added ? (
                        <View style={styles.addedPill}>
                          <RellyText variant="bold" style={styles.addedPillText}>
                            ✓ Added
                          </RellyText>
                        </View>
                      ) : (
                        <Pressable
                          disabled={addSharedGuestMutation.isPending}
                          onPress={() => addSharedGuestMutation.mutate(g.guestAccountId)}
                        >
                          <View style={styles.addBtn}>
                            <RellyText variant="extrabold" style={styles.addBtnText}>
                              + Add
                            </RellyText>
                          </View>
                        </Pressable>
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}
        </View>
      )}
    </BottomSheet>
  );
}

/**
 * 1:1 match of `ImportPlayersSheet` (`apps/web/src/components/groups/import-players-panel.tsx`):
 * Paste a list of names/@usernames OR import directly from another group you organize.
 */
export function ImportPlayersSheet({
  visible,
  onClose,
  groupId,
  sessionId,
  onImported,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly groupId: string;
  /** Also checks everyone in to this open play session. */
  readonly sessionId?: string;
  /** Gets the result message in place of the alert. */
  readonly onImported?: (message: string) => void;
}) {
  const { api } = useAuth();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<"paste" | "group">("paste");
  const [pasteText, setPasteText] = useState("");
  const [defaultRating, setDefaultRating] = useState(3.5);
  const [defaultGender, setDefaultGender] = useState<PlayerGender | null>(null);
  const [sourceGroupId, setSourceGroupId] = useState<string>("");
  const [selectedSourceIds, setSelectedSourceIds] = useState<readonly string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const parsedLines = useMemo(
    () =>
      pasteText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
        .slice(0, 50),
    [pasteText],
  );

  const importableGroupsQuery = useQuery({
    queryKey: ["importable-groups", groupId],
    queryFn: () => api.groups.importableGroups(groupId),
    enabled: visible && mode === "group",
  });

  const activeSourceGroupId = sourceGroupId || importableGroupsQuery.data?.groups[0]?.id || "";

  const sourcePlayersQuery = useQuery({
    queryKey: ["importable-group-players", groupId, activeSourceGroupId],
    queryFn: () => api.groups.importableGroupPlayers(groupId, activeSourceGroupId),
    enabled: visible && mode === "group" && Boolean(activeSourceGroupId),
  });

  const importMutation = useMutation({
    mutationFn: async () => {
      const entries: ImportEntryInput[] = [];
      if (mode === "paste") {
        const usernames = parsedLines
          .filter((l) => l.startsWith("@"))
          .map((l) => l.slice(1).trim().toLowerCase())
          .filter(Boolean);
        const resolved =
          usernames.length > 0
            ? (await api.groups.resolveImportUsernames(groupId, usernames)).accounts
            : {};
        for (const line of parsedLines) {
          if (line.startsWith("@")) {
            const key = line.slice(1).trim().toLowerCase();
            const match = resolved[key];
            if (match && !match.alreadyInGroup) {
              entries.push({ kind: "account", accountId: match.accountId });
            }
          } else {
            entries.push({
              kind: "guest",
              name: line,
              gender: defaultGender,
              initialRating: defaultRating,
            });
          }
        }
      } else {
        const players = sourcePlayersQuery.data?.players ?? [];
        for (const p of players) {
          if (p.alreadyInGroup || !selectedSourceIds.includes(p.sourcePlayerId)) continue;
          if (p.accountId) {
            entries.push({ kind: "account", accountId: p.accountId });
          } else if (p.guestAccountId) {
            entries.push({ kind: "guest_account", guestAccountId: p.guestAccountId });
          } else {
            entries.push({
              kind: "guest",
              name: p.name,
              gender: p.gender,
              initialRating: p.rating ?? 3.5,
            });
          }
        }
      }
      if (entries.length === 0) {
        throw new Error("Select at least one player to import.");
      }
      return api.groups.importPlayers(groupId, entries, sessionId);
    },
    onSuccess: (res) => {
      setError(null);
      setPasteText("");
      setSelectedSourceIds([]);
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      onClose();
      const message = `Added ${res.addedCount} ${res.addedCount === 1 ? "player" : "players"} to the ${sessionId ? "session" : "roster"}.`;
      if (onImported) onImported(message);
      else Alert.alert("Players Imported", message);
    },
    onError: (err) =>
      setError(err instanceof Error ? err.message : "Failed to import players."),
  });

  const eligibleSourcePlayers = (sourcePlayersQuery.data?.players ?? []).filter(
    (p) => !p.alreadyInGroup,
  );
  const countToImport = mode === "paste" ? parsedLines.length : selectedSourceIds.length;

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="IMPORT PLAYERS"
      subtitle="Paste names/@usernames or copy from another group"
      footer={
        <Button
          label={
            countToImport > 0
              ? `Import ${countToImport} ${countToImport === 1 ? "Player" : "Players"}`
              : "Import Players"
          }
          size="lg"
          loading={importMutation.isPending}
          disabled={countToImport === 0}
          onPress={() => importMutation.mutate()}
        />
      }
    >
      <SegmentedTabs
        value={mode}
        onChange={(next) => {
          setMode(next);
          setError(null);
        }}
        options={[
          { value: "paste", label: "Paste List" },
          { value: "group", label: "From Group" },
        ]}
      />

      {error ? (
        <View style={styles.errorBox}>
          <RellyText variant="bold" style={styles.errorText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      {mode === "paste" ? (
        <View style={styles.stack}>
          <View style={styles.fieldGroup}>
            <RellyText variant="bold" style={styles.fieldLabel}>
              Player List
            </RellyText>
            <TextInput
              value={pasteText}
              onChangeText={setPasteText}
              multiline
              numberOfLines={5}
              placeholder={"Alex\n@hermione\nJordan\nSam"}
              placeholderTextColor={colors.muted}
              textAlignVertical="top"
              style={styles.pasteInput}
            />
          </View>

          <View style={styles.fieldGroup}>
            <RellyText variant="bold" style={styles.fieldLabel}>
              Default Rating
            </RellyText>
            <View style={styles.chipRow}>
              {RATING_PRESETS.map((r) => (
                <Pressable key={r} style={styles.flex} onPress={() => setDefaultRating(r)}>
                  <View style={[styles.choiceChip, defaultRating === r && styles.choiceChipActive]}>
                    <RellyText
                      variant="mono"
                      style={[
                        styles.choiceChipText,
                        defaultRating === r && styles.choiceChipTextActive,
                      ]}
                    >
                      {r.toFixed(1)}
                    </RellyText>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.fieldGroup}>
            <RellyText variant="bold" style={styles.fieldLabel}>
              Default Gender (Optional)
            </RellyText>
            <View style={styles.chipRow}>
              {(
                [
                  { id: null, label: "None" },
                  { id: "male", label: "Male" },
                  { id: "female", label: "Female" },
                ] as const
              ).map((g) => (
                <Pressable
                  key={String(g.id)}
                  style={styles.flex}
                  onPress={() => setDefaultGender(g.id)}
                >
                  <View style={[styles.choiceChip, defaultGender === g.id && styles.choiceChipActive]}>
                    <RellyText
                      variant="bold"
                      style={[
                        styles.choiceChipText,
                        defaultGender === g.id && styles.choiceChipTextActive,
                      ]}
                    >
                      {g.label}
                    </RellyText>
                  </View>
                </Pressable>
              ))}
            </View>
          </View>
        </View>
      ) : (
        <View style={styles.stack}>
          {(importableGroupsQuery.data?.groups ?? []).length === 0 ? (
            <RellyText variant="body" style={styles.helperCopy}>
              No other groups available to import from.
            </RellyText>
          ) : (
            <>
              <View style={styles.chipRowWrap}>
                {(importableGroupsQuery.data?.groups ?? []).map((g) => {
                  const active = g.id === activeSourceGroupId;
                  return (
                    <Pressable
                      key={g.id}
                      onPress={() => {
                        setSourceGroupId(g.id);
                        setSelectedSourceIds([]);
                      }}
                    >
                      <View style={[styles.groupChip, active && styles.groupChipActive]}>
                        <RellyText variant="bold" style={styles.choiceChipText}>
                          {g.name} ({g.playerCount})
                        </RellyText>
                      </View>
                    </Pressable>
                  );
                })}
              </View>

              {eligibleSourcePlayers.length > 0 ? (
                <View style={styles.selectAllRow}>
                  <RellyText variant="bold" style={styles.fieldLabel}>
                    Select players ({selectedSourceIds.length}/{eligibleSourcePlayers.length})
                  </RellyText>
                  <Pressable
                    onPress={() =>
                      setSelectedSourceIds(
                        selectedSourceIds.length === eligibleSourcePlayers.length
                          ? []
                          : eligibleSourcePlayers.map((p) => p.sourcePlayerId),
                      )
                    }
                  >
                    <RellyText variant="extrabold" style={styles.linkUnderline}>
                      {selectedSourceIds.length === eligibleSourcePlayers.length
                        ? "Clear all"
                        : "Select all"}
                    </RellyText>
                  </Pressable>
                </View>
              ) : null}

              <View style={styles.borderedList}>
                {sourcePlayersQuery.isLoading ? (
                  <View style={styles.emptyPad}>
                    <RellyText variant="body" style={styles.helperCopy}>
                      Loading roster…
                    </RellyText>
                  </View>
                ) : (sourcePlayersQuery.data?.players ?? []).length === 0 ? (
                  <View style={styles.emptyPad}>
                    <RellyText variant="body" style={styles.helperCopy}>
                      No players in this group.
                    </RellyText>
                  </View>
                ) : (
                  (sourcePlayersQuery.data?.players ?? []).map((p, idx) => {
                    const checked = selectedSourceIds.includes(p.sourcePlayerId);
                    return (
                      <Pressable
                        key={p.sourcePlayerId}
                        disabled={p.alreadyInGroup}
                        onPress={() =>
                          setSelectedSourceIds((prev) =>
                            prev.includes(p.sourcePlayerId)
                              ? prev.filter((id) => id !== p.sourcePlayerId)
                              : [...prev, p.sourcePlayerId],
                          )
                        }
                      >
                        <View
                          style={[
                            styles.searchRow,
                            idx > 0 && styles.rowBorder,
                            checked && styles.rowSelected,
                          ]}
                        >
                          <View
                            style={[
                              styles.checkSquare,
                              checked && styles.checkSquareChecked,
                            ]}
                          >
                            {checked ? (
                              <CheckIcon size={12} color={colors.accent} strokeWidth={3} />
                            ) : null}
                          </View>
                          <View style={styles.flex}>
                            <RellyText variant="extrabold" style={styles.rowTitle}>
                              {p.name}
                            </RellyText>
                            <RellyText variant="bold" style={styles.rowMeta}>
                              {p.username ? `@${p.username}` : "Guest"}
                            </RellyText>
                          </View>
                          {p.alreadyInGroup ? (
                            <View style={styles.addedPill}>
                              <RellyText variant="bold" style={styles.addedPillText}>
                                In Group
                              </RellyText>
                            </View>
                          ) : null}
                        </View>
                      </Pressable>
                    );
                  })
                )}
              </View>
            </>
          )}
        </View>
      )}
    </BottomSheet>
  );
}

/**
 * 1:1 match of `PlayerPreviewSheet` (`apps/web/src/components/groups/player-preview-sheet.tsx`).
 */
export function PlayerPreviewSheet({
  player,
  onClose,
  groupId,
  canManage,
  isHost,
  onTogglePin,
  onEditGuest,
  onLinkGuest,
  onRemove,
}: {
  readonly player: RosterPlayerSummary | null;
  readonly onClose: () => void;
  readonly groupId: string;
  readonly canManage: boolean;
  readonly isHost: boolean;
  readonly onTogglePin: (player: RosterPlayerSummary) => void;
  readonly onEditGuest: (player: RosterPlayerSummary) => void;
  readonly onLinkGuest: (player: RosterPlayerSummary) => void;
  readonly onRemove: (player: RosterPlayerSummary) => void;
}) {
  const router = useRouter();
  if (!player) return null;

  const hasLinkedAccount = Boolean(player.accountId && player.username);
  const role = player.isHost ? "host" : player.isOrganizer ? "organizer" : null;
  const canRemove = canManage && !player.isHost && (!player.isOrganizer || isHost);
  const guestShareToken = player.guest?.shareToken ?? null;
  const genderLabel =
    player.gender === "male" ? "Male" : player.gender === "female" ? "Female" : null;
  const subtitleParts = [
    player.username ? `@${player.username}` : "Guest",
    genderLabel,
  ].filter(Boolean);

  return (
    <BottomSheet visible={Boolean(player)} onClose={onClose} title="">
      <View style={styles.previewHeader}>
        <PlayerAvatar
          name={player.name}
          color={player.avatarColor}
          avatarIcon={player.avatarIcon}
          size={56}
          isPinned={player.pinned}
          role={role}
        />
        <View style={styles.flex}>
          <View style={styles.previewNameRow}>
            <RellyText variant="display" style={styles.previewName} numberOfLines={1}>
              {player.name}
            </RellyText>
            {role ? (
              <View
                style={[
                  styles.roleChip,
                  role === "host" ? styles.roleChipHost : styles.roleChipOrg,
                ]}
              >
                <RellyText variant="bold" style={styles.roleChipText}>
                  {role === "host" ? "Host" : "Organizer"}
                </RellyText>
              </View>
            ) : null}
          </View>
          {subtitleParts.length > 0 ? (
            <RellyText variant="bold" style={styles.rowMeta}>
              {subtitleParts.join(" · ")}
            </RellyText>
          ) : null}
        </View>
      </View>

      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <RellyText variant="mono" style={styles.statBoxVal}>
            {player.dupr ?? "—"}
          </RellyText>
          <RellyText variant="bold" style={styles.statBoxLabel}>
            RATING
          </RellyText>
        </View>
        <View style={styles.statBox}>
          <RellyText variant="mono" style={styles.statBoxVal}>
            {player.ratedGamesPlayed}
          </RellyText>
          <RellyText variant="bold" style={styles.statBoxLabel}>
            {player.ratedGamesPlayed === 1 ? "GAME" : "GAMES"}
          </RellyText>
        </View>
        <View style={styles.statBox}>
          <RellyText variant="mono" style={styles.statBoxVal}>
            {player.rank ? `#${player.rank}` : "—"}
          </RellyText>
          <RellyText variant="bold" style={styles.statBoxLabel}>
            RANK
          </RellyText>
        </View>
      </View>

      {hasLinkedAccount && player.username ? (
        <Button
          label="View Full Profile →"
          size="lg"
          onPress={() => {
            const u = player.username!;
            onClose();
            router.push({ pathname: "/players/[username]", params: { username: u } });
          }}
        />
      ) : guestShareToken ? (
        <Button
          label="View Guest Profile →"
          size="lg"
          onPress={() => {
            onClose();
            router.push(
              `/guests/${encodeURIComponent(guestShareToken)}?fromGroup=${encodeURIComponent(groupId)}` as never,
            );
          }}
        />
      ) : null}

      {!player.accountId && canManage ? (
        <View style={styles.stackTight}>
          <View style={styles.bottomActionsRow}>
            <View style={styles.flex}>
              <Button
                label="Edit Guest"
                variant="secondary"
                onPress={() => {
                  onClose();
                  onEditGuest(player);
                }}
              />
            </View>
            <View style={styles.flex}>
              <Button
                label="Link / Merge"
                variant="secondary"
                onPress={() => {
                  onClose();
                  onLinkGuest(player);
                }}
              />
            </View>
          </View>
          {guestShareToken ? (
            <Button
              label="Share Guest Profile"
              variant="secondary"
              onPress={() => {
                onClose();
                void Share.share({
                  message: `View ${player.name}'s guest profile on Relly: https://relly.app/guests/${guestShareToken}?fromGroup=${groupId}`,
                });
              }}
            />
          ) : null}
        </View>
      ) : null}

      {canManage ? (
        <View style={styles.bottomActionsRow}>
          <View style={styles.flex}>
            <Button
              label={player.pinned ? "Unpin" : "Pin to Top"}
              variant="secondary"
              onPress={() => {
                onTogglePin(player);
                onClose();
              }}
            />
          </View>
          {canRemove ? (
            <View style={styles.flex}>
              <Button
                label="Remove"
                variant="danger"
                onPress={() => {
                  onClose();
                  onRemove(player);
                }}
              />
            </View>
          ) : null}
        </View>
      ) : null}
    </BottomSheet>
  );
}

/**
 * 1:1 match of `RosterPlayerMenu` (`apps/web/src/components/groups/roster/roster-player-menu.tsx`).
 */
export function RosterPlayerMenuSheet({
  player,
  onClose,
  groupId,
  isHost,
  onTogglePin,
  onEditGuest,
  onLinkGuest,
  onToggleOrganizer,
  onTransferHost,
  onRemove,
}: {
  readonly player: RosterPlayerSummary | null;
  readonly onClose: () => void;
  readonly groupId: string;
  readonly isHost: boolean;
  readonly onTogglePin: (player: RosterPlayerSummary) => void;
  readonly onEditGuest: (player: RosterPlayerSummary) => void;
  readonly onLinkGuest: (player: RosterPlayerSummary) => void;
  readonly onToggleOrganizer: (player: RosterPlayerSummary) => void;
  readonly onTransferHost: (player: RosterPlayerSummary) => void;
  readonly onRemove: (player: RosterPlayerSummary) => void;
}) {
  const router = useRouter();
  if (!player) return null;

  const canManageOrg = !player.isHost && isHost && Boolean(player.isOrganizer || player.accountId);
  const canTransfer = !player.isHost && isHost && Boolean(player.accountId);
  const canRemove = !player.isHost && (!player.isOrganizer || isHost);
  const guestShareToken = player.guest?.shareToken ?? null;
  const subtitle = player.username
    ? `@${player.username}${player.dupr ? ` · ${player.dupr}` : ""}`
    : (player.dupr ?? "Guest");

  return (
    <BottomSheet
      visible={Boolean(player)}
      onClose={onClose}
      title={player.name.toUpperCase()}
      subtitle={subtitle}
    >
      <View style={styles.menuSection}>
        <Pressable
          onPress={() => {
            onTogglePin(player);
            onClose();
          }}
          accessibilityRole="button"
        >
          <View style={styles.menuItem}>
            <RellyText variant="bold" style={styles.menuItemText}>
              {player.pinned ? "Unpin player" : "Pin player"}
            </RellyText>
          </View>
        </Pressable>

        {player.username ? (
          <Pressable
            onPress={() => {
              const u = player.username!;
              onClose();
              router.push({ pathname: "/players/[username]", params: { username: u } });
            }}
            accessibilityRole="button"
          >
            <View style={styles.menuItem}>
              <RellyText variant="bold" style={styles.menuItemText}>
                View profile
              </RellyText>
            </View>
          </Pressable>
        ) : guestShareToken ? (
          <Pressable
            onPress={() => {
              onClose();
              router.push(
                `/guests/${encodeURIComponent(guestShareToken)}?fromGroup=${encodeURIComponent(groupId)}` as never,
              );
            }}
            accessibilityRole="button"
          >
            <View style={styles.menuItem}>
              <RellyText variant="bold" style={styles.menuItemText}>
                View guest profile
              </RellyText>
            </View>
          </Pressable>
        ) : null}

        {!player.accountId ? (
          <>
            {guestShareToken ? (
              <Pressable
                onPress={() => {
                  onClose();
                  void Share.share({
                    message: `View ${player.name}'s guest profile on Relly: https://relly.app/guests/${guestShareToken}?fromGroup=${groupId}`,
                  });
                }}
                accessibilityRole="button"
              >
                <View style={styles.menuItem}>
                  <RellyText variant="bold" style={styles.menuItemText}>
                    Share profile
                  </RellyText>
                </View>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => {
                onClose();
                onEditGuest(player);
              }}
              accessibilityRole="button"
            >
              <View style={styles.menuItem}>
                <RellyText variant="bold" style={styles.menuItemText}>
                  Edit guest
                </RellyText>
              </View>
            </Pressable>
            <Pressable
              onPress={() => {
                onClose();
                onLinkGuest(player);
              }}
              accessibilityRole="button"
            >
              <View style={styles.menuItem}>
                <RellyText variant="bold" style={styles.menuItemText}>
                  Link / merge account
                </RellyText>
              </View>
            </Pressable>
          </>
        ) : null}
      </View>

      {canManageOrg ? (
        <>
          <View style={styles.menuDivider} />
          <View style={styles.menuSection}>
            <Pressable
              onPress={() => {
                onToggleOrganizer(player);
                onClose();
              }}
              accessibilityRole="button"
            >
              <View style={styles.menuItem}>
                <RellyText variant="bold" style={styles.menuItemText}>
                  {player.isOrganizer ? "Remove organizer" : "Make a group organizer"}
                </RellyText>
              </View>
            </Pressable>

            {canTransfer ? (
              <Pressable
                onPress={() => {
                  onClose();
                  onTransferHost(player);
                }}
                accessibilityRole="button"
              >
                <View style={styles.menuItem}>
                  <RellyText variant="bold" style={styles.menuItemText}>
                    Transfer host
                  </RellyText>
                </View>
              </Pressable>
            ) : null}
          </View>
        </>
      ) : null}

      {canRemove ? (
        <>
          <View style={styles.menuDivider} />
          <View style={styles.menuSection}>
            <Pressable
              onPress={() => {
                onClose();
                onRemove(player);
              }}
              accessibilityRole="button"
            >
              <View style={styles.menuItem}>
                <RellyText variant="bold" style={styles.menuItemDanger}>
                  Remove player
                </RellyText>
              </View>
            </Pressable>
          </View>
        </>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: 12 },
  stackTight: { gap: 8 },
  errorBox: {
    padding: 10,
    borderRadius: radii.control,
    borderWidth: 1.5,
    borderColor: tints.errorBorder,
    backgroundColor: tints.errorBg,
  },
  errorText: { fontSize: 12, color: tints.errorText },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 46,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  searchInput: {
    flex: 1,
    minHeight: 42,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  helperCopy: { fontSize: 13, color: colors.mutedStrong },
  emptyPad: { padding: 14, alignItems: "center" },
  emptySearchBox: {
    padding: 16,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    gap: 4,
  },
  borderedList: {
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowSelected: { backgroundColor: colors.accentSoft },
  nameInline: { flexDirection: "row", alignItems: "center", gap: 6 },
  rowTitle: { fontSize: 14, color: colors.ink },
  rowMeta: { fontSize: 12, color: colors.mutedStrong },
  addedPill: {
    borderRadius: radii.pill,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  addedPillText: { fontSize: 11, color: colors.ink },
  addBtn: {
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  addBtnText: { fontSize: 12, color: colors.ink },
  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 13, color: colors.ink },
  ratingHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  ratingVal: { fontSize: 14, color: colors.ink },
  chipRow: { flexDirection: "row", gap: 8 },
  chipRowWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  choiceChip: {
    minHeight: 40,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceChipActive: { backgroundColor: colors.ink },
  choiceChipText: { fontSize: 13, color: colors.ink },
  choiceChipTextActive: { color: colors.accent },
  groupChip: {
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  groupChipActive: { backgroundColor: colors.accent },
  selectAllRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  linkUnderline: { fontSize: 12, color: colors.ink, textDecorationLine: "underline" },
  checkSquare: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  checkSquareChecked: { backgroundColor: colors.ink },
  pasteInput: {
    minHeight: 110,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 12,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  previewHeader: { flexDirection: "row", alignItems: "center", gap: 14 },
  previewNameRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  previewName: { fontSize: 26, lineHeight: 28, color: colors.ink },
  roleChip: {
    borderRadius: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  roleChipHost: { backgroundColor: colors.warning },
  roleChipOrg: { backgroundColor: colors.organizerRowHover },
  roleChipText: { fontSize: 11, color: colors.ink },
  statsRow: { flexDirection: "row", gap: 8 },
  statBox: {
    flex: 1,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingVertical: 12,
    alignItems: "center",
    gap: 2,
  },
  statBoxVal: { fontSize: 18, color: colors.ink },
  statBoxLabel: { fontSize: 10, letterSpacing: 0.5, color: colors.mutedStrong },
  bottomActionsRow: { flexDirection: "row", gap: 10 },
  menuSection: { gap: 4 },
  menuItem: {
    minHeight: 46,
    borderRadius: 12,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  menuItemText: { fontSize: 15, color: colors.ink },
  menuItemDanger: { fontSize: 15, color: colors.dangerText },
  menuDivider: { height: 1, backgroundColor: colors.divider, marginVertical: 4 },
});
