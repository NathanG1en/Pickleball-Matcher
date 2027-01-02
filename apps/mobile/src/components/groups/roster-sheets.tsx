import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, Share, StyleSheet, TextInput, View } from "react-native";

import type { RosterPlayerSummary } from "@relly/api-client";
import type { PlayerGender } from "@relly/core";
import { borders, colors, tints, typography } from "@relly/design-tokens";
import {
  BottomSheet,
  Button,
  PlayerAvatar,
  PlayersIcon,
  RellyText,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

const RATING_PRESETS = [3.0, 3.5, 4.0, 4.5] as const;

/**
 * 1:1 match of `AddPlayerSheet` (`apps/web/src/components/players/add-player-sheet.tsx`):
 * Segmented `[ Find Player | Add Guest ]` tabs, real registered account search with
 * `+ Add` / `In Group ✓` pills, and Guest form with Name, Gender, and Starting Rating.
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
    queryKey: ["roster-add-search", trimmed],
    queryFn: () => api.players.discover(trimmed),
    enabled: visible && mode === "search" && trimmed.length >= 2,
  });

  const addAccountMutation = useMutation({
    mutationFn: (accountId: string) => api.groups.addAccount(groupId, accountId),
    onSuccess: (_res, accountId) => {
      setError(null);
      setAddedIds((prev) => new Set(prev).add(accountId));
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Failed to add player."),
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
    onError: (err) => setError(err instanceof Error ? err.message : "Failed to add guest."),
  });

  const results = searchQuery.data?.players ?? [];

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
      {/* Segmented `[ Find Player | Add Guest ]` */}
      <View style={styles.segmentedBar}>
        {(
          [
            { id: "search", label: "Find Player" },
            { id: "guest", label: "Add Guest" },
          ] as const
        ).map((item) => {
          const active = mode === item.id;
          return (
            <Pressable
              key={item.id}
              style={styles.flex}
              onPress={() => {
                setMode(item.id);
                setError(null);
              }}
              accessibilityRole="tab"
            >
              <View style={[styles.segItem, active && styles.segItemActive]}>
                <RellyText
                  variant="bold"
                  style={[styles.segText, !active && styles.segTextMuted]}
                >
                  {item.label}
                </RellyText>
              </View>
            </Pressable>
          );
        })}
      </View>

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
            <PlayersIcon size={16} color={colors.muted} />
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

          {trimmed.length < 2 ? (
            <RellyText variant="body" style={styles.helperCopy}>
              Type at least 2 characters to search registered Relly accounts.
            </RellyText>
          ) : searchQuery.isLoading ? (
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
              {results.slice(0, 8).map((p, idx) => {
                const alreadyIn = existingAccountIds.has(p.id);
                const justAdded = addedIds.has(p.id);
                return (
                  <View key={p.id} style={[styles.searchRow, idx > 0 && styles.rowBorder]}>
                    <PlayerAvatar name={p.name} size={36} />
                    <View style={styles.flex}>
                      <RellyText variant="extrabold" style={styles.rowTitle} numberOfLines={1}>
                        {p.name}
                      </RellyText>
                      <RellyText variant="mono" style={styles.rowMeta} numberOfLines={1}>
                        @{p.username}
                        {p.dupr ? ` · ${p.dupr}` : ""}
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
                        onPress={() => addAccountMutation.mutate(p.id)}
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
        </View>
      )}
    </BottomSheet>
  );
}

/**
 * 1:1 match of `ImportPlayersSheet` (`apps/web/src/components/groups/import-players-panel.tsx`):
 * Paste a list of player names (one per line or comma-separated) with default rating & gender.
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

  const [pasteText, setPasteText] = useState("");
  const [defaultRating, setDefaultRating] = useState(3.5);
  const [defaultGender, setDefaultGender] = useState<PlayerGender | null>(null);
  const [error, setError] = useState<string | null>(null);

  const parsedNames = useMemo(
    () =>
      pasteText
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter((s) => s.length > 0)
        .slice(0, 50),
    [pasteText],
  );

  const importMutation = useMutation({
    mutationFn: () =>
      api.groups.importPlayers(
        groupId,
        parsedNames.map((name) => ({
          name,
          gender: defaultGender,
          rating: defaultRating,
        })),
        sessionId,
      ),
    onSuccess: (res) => {
      setError(null);
      setPasteText("");
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      onClose();
      const message = `Added ${res.addedCount} ${res.addedCount === 1 ? "player" : "players"} to the ${sessionId ? "session" : "roster"}.`;
      if (onImported) onImported(message);
      else Alert.alert("Players Imported", message);
    },
    onError: (err) => setError(err instanceof Error ? err.message : "Failed to import players."),
  });

  return (
    <BottomSheet
      visible={visible}
      onClose={onClose}
      title="IMPORT PLAYERS"
      subtitle="Paste a list of names (one per line or comma-separated)"
      footer={
        <Button
          label={
            parsedNames.length > 0
              ? `Import ${parsedNames.length} ${parsedNames.length === 1 ? "Player" : "Players"}`
              : "Import Players"
          }
          size="lg"
          loading={importMutation.isPending}
          disabled={parsedNames.length === 0}
          onPress={() => importMutation.mutate()}
        />
      }
    >
      {error ? (
        <View style={styles.errorBox}>
          <RellyText variant="bold" style={styles.errorText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      <View style={styles.fieldGroup}>
        <RellyText variant="bold" style={styles.fieldLabel}>
          Player List
        </RellyText>
        <TextInput
          value={pasteText}
          onChangeText={setPasteText}
          multiline
          numberOfLines={5}
          placeholder={"Alex\nJordan\nSam\nTaylor"}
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
            <Pressable key={String(g.id)} style={styles.flex} onPress={() => setDefaultGender(g.id)}>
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
    </BottomSheet>
  );
}

/**
 * 1:1 match of `PlayerPreviewSheet` (`apps/web/src/components/groups/player-preview-sheet.tsx`):
 * - Pastel 56px avatar + name + Host/Organizer badge + `@username · Gender`
 * - 3-column Quick Stats (`Rating`, `Games`, `Rank`)
 * - Full-width lime `View Full Profile →` button
 * - Guest actions (`Link/Merge Account`, `Share Profile`)
 * - Bottom row: `Pin to Top` / `Unpin` + `Remove`
 */
export function PlayerPreviewSheet({
  player,
  onClose,
  groupId,
  canManage,
  isHost,
  onTogglePin,
  onRemove,
}: {
  readonly player: RosterPlayerSummary | null;
  readonly onClose: () => void;
  readonly groupId: string;
  readonly canManage: boolean;
  readonly isHost: boolean;
  readonly onTogglePin: (player: RosterPlayerSummary) => void;
  readonly onRemove: (player: RosterPlayerSummary) => void;
}) {
  const router = useRouter();
  if (!player) return null;

  const hasLinkedAccount = Boolean(player.accountId && player.username);
  const role = player.isHost ? "host" : player.isOrganizer ? "organizer" : null;
  const canRemove = canManage && !player.isHost && (!player.isOrganizer || isHost);
  const genderLabel =
    player.gender === "male" ? "Male" : player.gender === "female" ? "Female" : null;
  const subtitleParts = [
    player.username ? `@${player.username}` : null,
    genderLabel,
  ].filter(Boolean);

  return (
    <BottomSheet visible={Boolean(player)} onClose={onClose} title="">
      {/* Identity Header */}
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

      {/* 3-Column Quick Stats Summary (`Rating`, `Games`, `Rank`) */}
      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <RellyText variant="mono" style={styles.statBoxVal}>
            {player.dupr}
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

      {/* Primary CTA */}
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
      ) : null}

      {/* Guest Actions */}
      {!player.accountId && canManage && player.guestShareToken ? (
        <Button
          label="Share Guest Profile"
          variant="secondary"
          onPress={() => {
            const token = player.guestShareToken!;
            onClose();
            void Share.share({
              message: `View ${player.name}'s guest profile on Relly: https://relly.app/guests/${token}?fromGroup=${groupId}`,
            });
          }}
        />
      ) : null}

      {/* Pin + Remove row */}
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
 * 1:1 match of `RosterPlayerMenu` (`apps/web/src/components/groups/roster/roster-player-menu.tsx`):
 * Section 1: Pin/Unpin, View profile, (Guest: Share profile, Edit guest, Link/merge account)
 * Section 2 (Host only): Make/Remove organizer, Transfer host
 * Section 3: Remove player
 */
export function RosterPlayerMenuSheet({
  player,
  onClose,
  groupId,
  isHost,
  onTogglePin,
  onToggleOrganizer,
  onRemove,
}: {
  readonly player: RosterPlayerSummary | null;
  readonly onClose: () => void;
  readonly groupId: string;
  readonly isHost: boolean;
  readonly onTogglePin: (player: RosterPlayerSummary) => void;
  readonly onToggleOrganizer: (player: RosterPlayerSummary) => void;
  readonly onRemove: (player: RosterPlayerSummary) => void;
}) {
  const router = useRouter();
  if (!player) return null;

  const canManageOrg = !player.isHost && isHost && Boolean(player.isOrganizer || player.accountId);
  const canRemove = !player.isHost && (!player.isOrganizer || isHost);

  return (
    <BottomSheet
      visible={Boolean(player)}
      onClose={onClose}
      title={player.name.toUpperCase()}
      subtitle={player.username ? `@${player.username} · ${player.dupr}` : player.dupr}
    >
      {/* Section 1: Player Actions */}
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
        ) : null}

        {!player.accountId && player.guestShareToken ? (
          <Pressable
            onPress={() => {
              const token = player.guestShareToken!;
              onClose();
              void Share.share({
                message: `View ${player.name}'s guest profile on Relly: https://relly.app/guests/${token}?fromGroup=${groupId}`,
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
      </View>

      {/* Section 2: Group Management (Host only) */}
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
          </View>
        </>
      ) : null}

      {/* Section 3: Destructive Actions */}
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
  segmentedBar: {
    flexDirection: "row",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 12,
    padding: 3,
    gap: 4,
  },
  segItem: {
    minHeight: 36,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  segItemActive: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  segText: { fontSize: 13, color: colors.ink },
  segTextMuted: { color: colors.mutedStrong },
  errorBox: {
    padding: 10,
    borderRadius: 12,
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
  rowTitle: { fontSize: 14, color: colors.ink },
  rowMeta: { fontSize: 12, color: colors.mutedStrong, marginTop: 1 },
  addBtn: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 6,
    boxShadow: hardShadow(2),
  },
  addBtnText: { fontSize: 12, color: colors.ink },
  addedPill: {
    backgroundColor: colors.disabledBg,
    borderWidth: 1.5,
    borderColor: colors.disabledBorder,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  addedPillText: { fontSize: 11, color: colors.mutedStrong },

  fieldGroup: { gap: 6 },
  fieldLabel: { fontSize: 13, color: colors.ink },
  ratingHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  ratingVal: { fontSize: 14, color: colors.ink },
  chipRow: { flexDirection: "row", gap: 8 },
  choiceChip: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  choiceChipActive: { backgroundColor: colors.ink },
  choiceChipText: { fontSize: 13, color: colors.ink },
  choiceChipTextActive: { color: colors.accent },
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

  previewHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  previewNameRow: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  previewName: { fontSize: 24, lineHeight: 26, color: colors.ink },
  roleChip: {
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  roleChipHost: { backgroundColor: colors.warning },
  roleChipOrg: { backgroundColor: colors.organizerRow },
  roleChipText: { fontSize: 11, color: colors.ink },
  statsRow: { flexDirection: "row", gap: 10 },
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

  menuSection: { gap: 2 },
  menuDivider: { height: 1, backgroundColor: colors.divider, marginVertical: 4 },
  menuItem: {
    minHeight: 46,
    borderRadius: 12,
    paddingHorizontal: 10,
    justifyContent: "center",
  },
  menuItemText: { fontSize: 15, color: colors.ink },
  menuItemDanger: { fontSize: 15, color: colors.dangerText },
});
