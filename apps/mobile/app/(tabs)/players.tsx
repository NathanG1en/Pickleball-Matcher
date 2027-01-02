import { useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import type { PlayerGender } from "@relly/core";
import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import {
  BottomSheet,
  Button,
  Card,
  ChevronRightIcon,
  FilterIcon,
  MobileScrollIconButton,
  PlayersIcon,
  RellyText,
  Screen,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

/**
 * 1:1 match of `apps/web/src/app/players/find/page.tsx` (`docs/pages/players.md`):
 * - Includes ALL registered accounts (both public and private)
 * - Shows `gender` only when allowed by the player's Profile visibility
 * - Shows `Rating: X.XX` only when allowed by the player's Rating visibility
 * - Players with hidden gender or rating are excluded when that filter is active
 * - Tapping any player opens `/players/[username]` with full server-side privacy intact
 */
export default function PlayersTabScreen() {
  const router = useRouter();
  const { api, account } = useAuth();
  const [query, setQuery] = useState("");
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [genderFilter, setGenderFilter] = useState<PlayerGender | null>(null);
  const [minRatingBand, setMinRatingBand] = useState<number | null>(null);

  const playersQuery = useQuery({
    queryKey: ["players-discover", query.trim()],
    queryFn: () => api.players.discover(query.trim()),
  });

  const activeFilterCount = (genderFilter ? 1 : 0) + (minRatingBand ? 1 : 0);

  const players = useMemo(() => {
    const list = playersQuery.data?.players ?? [];
    return list.filter((p) => {
      if (genderFilter && p.gender !== genderFilter) return false;
      if (minRatingBand !== null && p.ratingBand < minRatingBand) return false;
      return true;
    });
  }, [genderFilter, minRatingBand, playersQuery.data?.players]);

  return (
    <Screen
      scrollHeader={{
        align: "center",
        title: "Find Players",
        rightSlot: (
          <MobileScrollIconButton
            variant={activeFilterCount > 0 ? "accent" : "white"}
            accessibilityLabel="Filter players"
            onPress={() => setFilterSheetOpen(true)}
          >
            <FilterIcon size={16} color={colors.ink} />
          </MobileScrollIconButton>
        ),
      }}
    >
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
          {query.length > 0 ? (
            <Pressable onPress={() => setQuery("")} hitSlop={8} accessibilityLabel="Clear search">
              <RellyText variant="extrabold" style={styles.clearBtn}>
                ✕
              </RellyText>
            </Pressable>
          ) : null}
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
                activeFilterCount > 0 && styles.filterBtnActive,
                {
                  boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
                  transform: pressed
                    ? [{ translateX: 1 }, { translateY: 1 }]
                    : [{ translateX: 0 }, { translateY: 0 }],
                },
              ]}
            >
              <FilterIcon size={18} color={colors.ink} />
              {activeFilterCount > 0 ? (
                <View style={styles.filterBadge}>
                  <RellyText variant="extrabold" style={styles.filterBadgeText}>
                    {activeFilterCount}
                  </RellyText>
                </View>
              ) : null}
            </View>
          )}
        </Pressable>
      </View>

      {players.length === 0 ? (
        <Card style={styles.emptyCard}>
          <RellyText variant="body" style={styles.meta}>
            No matching players.
          </RellyText>
        </Card>
      ) : (
        <View style={styles.list}>
          {players.map((player) => {
            const isSelf = account?.id === player.id;
            const genderLabel =
              player.gender === "male" ? "Male" : player.gender === "female" ? "Female" : null;

            return (
              <Pressable
                key={player.id}
                accessibilityRole="button"
                onPress={() => {
                  if (isSelf) {
                    router.push("/(tabs)/profile");
                  } else {
                    router.push({
                      pathname: "/players/[username]",
                      params: { username: player.username },
                    });
                  }
                }}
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
                        {genderLabel ? `  ·  ${genderLabel}` : ""}
                        {player.dupr ? (
                          <>
                            {"  ·  Rating: "}
                            <RellyText variant="bold" style={styles.handle}>
                              {player.dupr}
                            </RellyText>
                          </>
                        ) : null}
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

      {/* Filter Players BottomSheet (`docs/pages/players.md`) */}
      <BottomSheet
        visible={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="FILTER PLAYERS"
        headerRight={
          activeFilterCount > 0 ? (
            <Pressable
              onPress={() => {
                setGenderFilter(null);
                setMinRatingBand(null);
              }}
            >
              <RellyText variant="bold" style={styles.resetLink}>
                Reset all
              </RellyText>
            </Pressable>
          ) : null
        }
        footer={<Button label="Done" size="lg" onPress={() => setFilterSheetOpen(false)} />}
      >
        <View style={styles.filterGroup}>
          <RellyText variant="bold" style={styles.name}>
            Gender
          </RellyText>
          <View style={styles.filterRow}>
            {[
              { label: "All", value: null as PlayerGender | null },
              { label: "Male", value: "male" as PlayerGender },
              { label: "Female", value: "female" as PlayerGender },
            ].map((opt) => (
              <Pressable key={opt.label} onPress={() => setGenderFilter(opt.value)}>
                <View style={[styles.chip, genderFilter === opt.value && styles.chipActive]}>
                  <RellyText variant="bold" style={styles.chipText}>
                    {opt.label}
                  </RellyText>
                </View>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.filterGroup}>
          <RellyText variant="bold" style={styles.name}>
            Minimum Rating (DUPR)
          </RellyText>
          <View style={styles.filterRow}>
            {[
              { label: "All", value: null as number | null },
              { label: "3.0+", value: 3.0 },
              { label: "3.5+", value: 3.5 },
              { label: "4.0+", value: 4.0 },
              { label: "4.5+", value: 4.5 },
            ].map((opt) => (
              <Pressable key={opt.label} onPress={() => setMinRatingBand(opt.value)}>
                <View style={[styles.chip, minRatingBand === opt.value && styles.chipActive]}>
                  <RellyText variant="bold" style={styles.chipText}>
                    {opt.label}
                  </RellyText>
                </View>
              </Pressable>
            ))}
          </View>
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 34, lineHeight: 36, color: colors.ink },
  searchRow: { flexDirection: "row", alignItems: "center", gap: 10 },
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
  clearBtn: { fontSize: 15, color: colors.mutedStrong },
  filterBtn: {
    width: 48,
    height: 48,
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  filterBtnActive: { backgroundColor: colors.accent },
  filterBadge: {
    position: "absolute",
    top: -6,
    right: -6,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  filterBadgeText: { fontSize: 11, color: colors.accent },
  emptyCard: { paddingVertical: spacing.lg },
  list: { gap: 12 },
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
  flex: { flex: 1, gap: 4 },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  name: { fontSize: 16, color: colors.ink },
  youPill: {
    backgroundColor: colors.warning,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  youPillText: { fontSize: 11, color: colors.ink },
  meta: { fontSize: 13, color: colors.mutedStrong },
  handle: { fontSize: 13, color: colors.ink },
  resetLink: { fontSize: 13, color: colors.ink, textDecorationLine: "underline" },
  filterGroup: { gap: 8 },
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
});
