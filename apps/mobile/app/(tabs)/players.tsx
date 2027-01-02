import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import {
  BottomSheet,
  Button,
  Card,
  ChevronRightIcon,
  FilterIcon,
  PlayerAvatar,
  PlayersIcon,
  RellyText,
  Screen,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

/**
 * 1:1 match of `apps/web/src/app/(app)/players/find/page.tsx` (`06-players.png`):
 * `FIND PLAYERS`, search bar + filter icon button, and shadowed white player cards
 * with yellow `You` pill, `@username · Rating: X.XX`, and right chevron.
 */
export default function PlayersTabScreen() {
  const { api, account } = useAuth();
  const [query, setQuery] = useState("");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [minDupr, setMinDupr] = useState<number | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<{
    readonly id: string;
    readonly name: string;
    readonly username: string;
    readonly dupr: string;
    readonly avatarColor: string | null;
  } | null>(null);

  const playersQuery = useQuery({
    queryKey: ["players-discover", query.trim()],
    queryFn: () => api.players.discover(query.trim()),
  });

  const players = useMemo(() => {
    const list = playersQuery.data?.players ?? [];
    if (minDupr === null) return list;
    return list.filter((p) => Number(p.dupr) >= minDupr);
  }, [minDupr, playersQuery.data?.players]);

  return (
    <Screen>
      <RellyText variant="display" style={styles.title}>
        FIND PLAYERS
      </RellyText>

      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <PlayersIcon size={18} color={colors.muted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="Search name or username"
            placeholderTextColor={colors.muted}
            style={styles.searchInput}
          />
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Filter players"
          onPress={() => setFilterSheetOpen(true)}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.filterBtn,
                {
                  boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                  transform: pressed
                    ? [{ translateX: 1 }, { translateY: 1 }]
                    : [{ translateX: 0 }, { translateY: 0 }],
                },
              ]}
            >
              <FilterIcon size={18} color={colors.ink} />
            </View>
          )}
        </Pressable>
      </View>

      {players.length === 0 ? (
        <Card style={styles.emptyCard}>
          <RellyText variant="body" style={styles.meta}>
            No matching public players.
          </RellyText>
        </Card>
      ) : (
        <View style={styles.list}>
          {players.map((player) => {
            const isSelf = account?.id === player.id;
            return (
              <Pressable
                key={player.id}
                accessibilityRole="button"
                onPress={() => setSelectedPlayer(player)}
              >
                {({ pressed }) => (
                  <View
                    style={[
                      styles.playerCard,
                      {
                        boxShadow: pressed ? "1px 1px 0px #000000" : "3px 3px 0px #000000",
                        transform: pressed
                          ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                          : [{ translateX: 0 }, { translateY: 0 }],
                      },
                    ]}
                  >
                    <View style={styles.flex}>
                      <View style={styles.nameRow}>
                        <RellyText variant="extrabold" style={styles.name}>
                          {player.name}
                        </RellyText>
                        {isSelf ? (
                          <View style={styles.youPill}>
                            <RellyText variant="extrabold" style={styles.youPillText}>
                              You
                            </RellyText>
                          </View>
                        ) : null}
                      </View>
                      <RellyText variant="body" style={styles.meta}>
                        <RellyText variant="bold" style={styles.handle}>
                          @{player.username}
                        </RellyText>
                        {"  ·  Rating: "}
                        <RellyText variant="bold" style={styles.handle}>
                          {player.dupr}
                        </RellyText>
                      </RellyText>
                    </View>
                    <ChevronRightIcon size={18} color={colors.ink} />
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      )}

      {/* Filter Players BottomSheet */}
      <BottomSheet
        visible={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="FILTER PLAYERS"
        footer={
          <Button label="Done" size="lg" onPress={() => setFilterSheetOpen(false)} />
        }
      >
        <RellyText variant="bold" style={styles.name}>
          Minimum Skill Level
        </RellyText>
        <View style={styles.filterRow}>
          {[
            { label: "Any", value: null },
            { label: "3.0+", value: 3.0 },
            { label: "3.5+", value: 3.5 },
            { label: "4.0+", value: 4.0 },
          ].map((opt) => (
            <Pressable key={opt.label} onPress={() => setMinDupr(opt.value)}>
              <View style={[styles.chip, minDupr === opt.value && styles.chipActive]}>
                <RellyText variant="bold" style={styles.chipText}>
                  {opt.label}
                </RellyText>
              </View>
            </Pressable>
          ))}
        </View>
      </BottomSheet>

      {/* Player Preview BottomSheet */}
      <BottomSheet
        visible={selectedPlayer !== null}
        onClose={() => setSelectedPlayer(null)}
        title={selectedPlayer?.name ?? "PLAYER"}
        subtitle={selectedPlayer ? `@${selectedPlayer.username}` : undefined}
      >
        {selectedPlayer ? (
          <View style={styles.previewRow}>
            <PlayerAvatar
              name={selectedPlayer.name}
              color={selectedPlayer.avatarColor}
              size={54}
            />
            <View style={styles.flex}>
              <RellyText variant="extrabold" style={styles.name}>
                {selectedPlayer.name}
              </RellyText>
              <RellyText variant="body" style={styles.meta}>
                @{selectedPlayer.username}
              </RellyText>
            </View>
            <View style={styles.ratingPill}>
              <RellyText variant="mono" style={styles.ratingText}>
                {selectedPlayer.dupr}
              </RellyText>
            </View>
          </View>
        ) : null}
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: {
    fontSize: 34,
    lineHeight: 36,
    color: colors.ink,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  searchBox: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: "2px 2px 0px #000000",
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  filterBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyCard: {
    paddingVertical: spacing.lg,
  },
  list: {
    gap: 12,
  },
  playerCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 15,
  },
  flex: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  name: {
    fontSize: 16,
    color: colors.ink,
  },
  youPill: {
    backgroundColor: colors.warning,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  youPillText: {
    fontSize: 11,
    color: colors.ink,
  },
  meta: {
    fontSize: 13,
    color: colors.mutedStrong,
  },
  handle: {
    fontSize: 13,
    color: colors.ink,
  },
  filterRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  chipActive: { backgroundColor: colors.accent },
  chipText: { fontSize: 13, color: colors.ink },
  previewRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  ratingPill: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 5,
  },
  ratingText: { fontSize: 14, color: colors.ink },
});
