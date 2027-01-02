import { useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import type { RosterPlayerSummary } from "@relly/api-client";
import {
  ROSTER_SORT_OPTIONS,
  createRosterSortComparator,
  type RosterSortOption,
} from "@relly/core/players/roster-helpers";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import {
  BottomSheet,
  Button,
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CrownIcon,
  ImportIcon,
  PlayerAvatar,
  RellyText,
  SearchIcon,
  UserPlusIcon,
  XIcon,
} from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";

type RosterFilterType = "all" | "pinned" | "organizers" | "members" | "guests" | "male" | "female";

const INITIAL_VISIBLE = 5;

/**
 * 1:1 match of `GroupOrganizersPanel` + `RosterToolbar` + `RosterPlayerRow`:
 * Yellow neobrutalist container, `Import` & `Add` buttons with icons, search input,
 * Filter & Sort dropdown sheets, Host/Organizer legend, 5-player collapse toggle, and white rows.
 */
export function GroupRosterSection({
  roster,
  canManageRoster,
  onOpenImport,
  onOpenAdd,
  onSelectPlayer,
  onOpenPlayerMenu,
}: {
  readonly roster: readonly RosterPlayerSummary[];
  readonly canManageRoster: boolean;
  readonly onOpenImport: () => void;
  readonly onOpenAdd: () => void;
  readonly onSelectPlayer: (player: RosterPlayerSummary) => void;
  readonly onOpenPlayerMenu: (player: RosterPlayerSummary) => void;
}) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<RosterFilterType>("all");
  const [sort, setSort] = useState<RosterSortOption>("name_asc");
  const [expanded, setExpanded] = useState(false);
  const [filterSheetOpen, setFilterSheetOpen] = useState(false);
  const [sortSheetOpen, setSortSheetOpen] = useState(false);

  const counts = useMemo(() => {
    let pinned = 0;
    let organizers = 0;
    let members = 0;
    let guests = 0;
    let male = 0;
    let female = 0;
    for (const p of roster) {
      if (p.pinned) pinned += 1;
      if (p.accountId) {
        members += 1;
        if (p.isHost || p.isOrganizer) organizers += 1;
      } else {
        guests += 1;
      }
      if (p.gender === "male") male += 1;
      if (p.gender === "female") female += 1;
    }
    return { pinned, organizers, members, guests, male, female };
  }, [roster]);

  const filterOptions = useMemo<{ value: RosterFilterType; label: string }[]>(
    () => [
      { value: "all", label: `All (${roster.length})` },
      { value: "pinned", label: `Pinned (${counts.pinned})` },
      { value: "organizers", label: `Organizers (${counts.organizers})` },
      { value: "members", label: `Members (${counts.members})` },
      { value: "guests", label: `Guests (${counts.guests})` },
      ...(counts.male > 0 || counts.female > 0
        ? [
            { value: "male" as const, label: `Male (${counts.male})` },
            { value: "female" as const, label: `Female (${counts.female})` },
          ]
        : []),
    ],
    [roster.length, counts],
  );

  const filteredAndSorted = useMemo(() => {
    const q = search.trim().toLowerCase().replace(/^@/, "");
    let list = [...roster];
    if (q) {
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) || (p.username ?? "").toLowerCase().includes(q),
      );
    }
    if (filter === "pinned") list = list.filter((p) => Boolean(p.pinned));
    else if (filter === "organizers") list = list.filter((p) => Boolean(p.isHost || p.isOrganizer));
    else if (filter === "members") list = list.filter((p) => Boolean(p.accountId));
    else if (filter === "guests") list = list.filter((p) => !p.accountId);
    else if (filter === "male" || filter === "female") {
      list = list.filter((p) => p.gender === filter);
    }

    const cmp = createRosterSortComparator(sort, (p: RosterPlayerSummary) => p.rating !== null);
    list.sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return cmp(a, b);
    });
    return list;
  }, [roster, search, filter, sort]);

  const isNarrowed = Boolean(search.trim()) || filter !== "all";
  const visible =
    expanded || isNarrowed ? filteredAndSorted : filteredAndSorted.slice(0, INITIAL_VISIBLE);

  const activeFilterLabel =
    filterOptions.find((o) => o.value === filter)?.label ?? `All (${roster.length})`;
  const activeSortLabel =
    ROSTER_SORT_OPTIONS.find((o) => o.value === sort)?.label ?? "Name (A–Z)";

  return (
    <View style={styles.rosterContainer}>
      <View style={styles.rosterHeader}>
        <RellyText variant="display" style={styles.rosterTitle}>
          ROSTER ({roster.length})
        </RellyText>
        {canManageRoster ? (
          <View style={styles.rosterHeaderBtns}>
            <Pressable onPress={onOpenImport} accessibilityRole="button" accessibilityLabel="Import players">
              {({ pressed }) => (
                <View
                  style={[
                    styles.headerToolBtn,
                    {
                      boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                      transform: pressed
                        ? [{ translateX: 1 }, { translateY: 1 }]
                        : [{ translateX: 0 }, { translateY: 0 }],
                    },
                  ]}
                >
                  <ImportIcon size={14} color={colors.ink} />
                  <RellyText variant="extrabold" style={styles.headerToolText}>
                    Import
                  </RellyText>
                </View>
              )}
            </Pressable>
            <Pressable onPress={onOpenAdd} accessibilityRole="button" accessibilityLabel="Add player or guest">
              {({ pressed }) => (
                <View
                  style={[
                    styles.headerToolBtn,
                    {
                      boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                      transform: pressed
                        ? [{ translateX: 1 }, { translateY: 1 }]
                        : [{ translateX: 0 }, { translateY: 0 }],
                    },
                  ]}
                >
                  <UserPlusIcon size={14} color={colors.ink} />
                  <RellyText variant="extrabold" style={styles.headerToolText}>
                    Add
                  </RellyText>
                </View>
              )}
            </Pressable>
          </View>
        ) : null}
      </View>

      {roster.length > 0 ? (
        <View style={styles.toolbar}>
          <View style={styles.rosterSearchBox}>
            <SearchIcon size={15} color={colors.muted} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder="Search name or username"
              placeholderTextColor={colors.muted}
              autoCapitalize="none"
              style={styles.rosterSearchInput}
            />
            {search.length > 0 ? (
              <Pressable onPress={() => setSearch("")} hitSlop={8}>
                <XIcon size={14} color={colors.mutedStrong} />
              </Pressable>
            ) : null}
          </View>

          <View style={styles.dropdownRow}>
            <Pressable
              onPress={() => setFilterSheetOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Filter roster"
            >
              {({ pressed }) => (
                <View
                  style={[
                    styles.dropdownBtn,
                    {
                      boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                      transform: pressed
                        ? [{ translateX: 1 }, { translateY: 1 }]
                        : [{ translateX: 0 }, { translateY: 0 }],
                    },
                  ]}
                >
                  <RellyText variant="bold" style={styles.dropdownText} numberOfLines={1}>
                    {activeFilterLabel}
                  </RellyText>
                  <ChevronDownIcon size={14} color={colors.ink} />
                </View>
              )}
            </Pressable>

            <Pressable
              onPress={() => setSortSheetOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Sort roster"
            >
              {({ pressed }) => (
                <View
                  style={[
                    styles.dropdownBtn,
                    {
                      boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                      transform: pressed
                        ? [{ translateX: 1 }, { translateY: 1 }]
                        : [{ translateX: 0 }, { translateY: 0 }],
                    },
                  ]}
                >
                  <RellyText variant="bold" style={styles.dropdownText} numberOfLines={1}>
                    {activeSortLabel}
                  </RellyText>
                  <ChevronDownIcon size={14} color={colors.ink} />
                </View>
              )}
            </Pressable>
          </View>

          {isNarrowed ? (
            <View style={styles.narrowRow}>
              <RellyText variant="bold" style={styles.narrowText}>
                Showing {filteredAndSorted.length} of {roster.length} players
              </RellyText>
              <Pressable
                onPress={() => {
                  setSearch("");
                  setFilter("all");
                }}
              >
                <RellyText variant="extrabold" style={styles.resetLink}>
                  Reset
                </RellyText>
              </Pressable>
            </View>
          ) : null}
        </View>
      ) : null}

      {roster.length === 0 ? (
        <View style={styles.emptyBox}>
          <RellyText variant="bold" style={styles.emptyText}>
            No players on the roster yet.
          </RellyText>
        </View>
      ) : filteredAndSorted.length === 0 ? (
        <View style={styles.emptyBoxCenter}>
          <RellyText variant="bold" style={styles.emptyText}>
            No players found matching your search or filters.
          </RellyText>
          <Pressable
            onPress={() => {
              setSearch("");
              setFilter("all");
            }}
          >
            <RellyText variant="extrabold" style={styles.resetLink}>
              Reset Filters
            </RellyText>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.legendRow}>
            <View style={styles.legendItem}>
              <View style={styles.hostBadgeDot}>
                <CrownIcon size={10} color={colors.ink} strokeWidth={2.4} />
              </View>
              <RellyText variant="bold" style={styles.legendText}>
                Host
              </RellyText>
            </View>
            <View style={styles.legendItem}>
              <View style={styles.orgBadgeDot}>
                <RellyText variant="extrabold" style={styles.badgeStar}>
                  ★
                </RellyText>
              </View>
              <RellyText variant="bold" style={styles.legendText}>
                Organizer
              </RellyText>
            </View>
          </View>

          <View style={styles.rosterWhiteList}>
            {visible.map((player, idx) => {
              const role = player.isHost ? "host" : player.isOrganizer ? "organizer" : null;
              const rowBg =
                role === "host"
                  ? styles.rowHost
                  : role === "organizer"
                    ? styles.rowOrg
                    : null;
              const subParts = [
                player.username ? `@${player.username}` : null,
                player.dupr ?? null,
              ].filter(Boolean);
              return (
                <Pressable
                  key={player.id}
                  onPress={() => onSelectPlayer(player)}
                  accessibilityRole="button"
                >
                  <View style={[styles.rosterRow, rowBg, idx > 0 && styles.rosterRowBorder]}>
                    <PlayerAvatar
                      name={player.name}
                      color={player.avatarColor}
                      avatarIcon={player.avatarIcon}
                      size={40}
                      isPinned={player.pinned}
                      role={role}
                    />
                    <View style={styles.flex}>
                      <RellyText variant="extrabold" style={styles.playerName} numberOfLines={1}>
                        {player.name}
                      </RellyText>
                      {subParts.length > 0 ? (
                        <RellyText variant="body" style={styles.subMeta} numberOfLines={1}>
                          {subParts.join(" · ")}
                        </RellyText>
                      ) : null}
                    </View>
                    {canManageRoster ? (
                      <Pressable
                        onPress={(e) => {
                          e.stopPropagation();
                          onOpenPlayerMenu(player);
                        }}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Options for ${player.name}`}
                      >
                        <View style={styles.rowMoreBtn}>
                          <RellyText variant="extrabold" style={styles.moreDots}>
                            ···
                          </RellyText>
                        </View>
                      </Pressable>
                    ) : player.username ? (
                      <ChevronRightIcon size={18} color={colors.ink} />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>

          {!isNarrowed && filteredAndSorted.length > INITIAL_VISIBLE ? (
            <Button
              label={expanded ? "Show fewer" : `View all ${filteredAndSorted.length} players`}
              variant="secondary"
              size="sm"
              onPress={() => setExpanded((v) => !v)}
            />
          ) : null}
        </>
      )}

      {/* Filter BottomSheet */}
      <BottomSheet
        visible={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="FILTER ROSTER"
      >
        <View style={styles.sheetList}>
          {filterOptions.map((opt) => {
            const active = filter === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => {
                  setFilter(opt.value);
                  setFilterSheetOpen(false);
                }}
              >
                <View style={[styles.sheetOption, active && styles.sheetOptionActive]}>
                  <RellyText variant="bold" style={styles.sheetOptionText}>
                    {opt.label}
                  </RellyText>
                  {active ? <CheckIcon size={16} color={colors.ink} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>

      {/* Sort BottomSheet */}
      <BottomSheet
        visible={sortSheetOpen}
        onClose={() => setSortSheetOpen(false)}
        title="SORT ROSTER"
      >
        <View style={styles.sheetList}>
          {ROSTER_SORT_OPTIONS.map((opt) => {
            const active = sort === opt.value;
            return (
              <Pressable
                key={opt.value}
                onPress={() => {
                  setSort(opt.value);
                  setSortSheetOpen(false);
                }}
              >
                <View style={[styles.sheetOption, active && styles.sheetOptionActive]}>
                  <RellyText variant="bold" style={styles.sheetOptionText}>
                    {opt.label}
                  </RellyText>
                  {active ? <CheckIcon size={16} color={colors.ink} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  rosterContainer: {
    backgroundColor: colors.rosterCard,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 20,
    padding: 14,
    gap: 12,
  },
  rosterHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  rosterTitle: { fontSize: 22, color: colors.ink },
  rosterHeaderBtns: { flexDirection: "row", gap: 8 },
  headerToolBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  headerToolText: { fontSize: 13, color: colors.ink },
  toolbar: { gap: 8 },
  rosterSearchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    paddingHorizontal: 12,
    minHeight: 42,
  },
  rosterSearchInput: {
    flex: 1,
    minHeight: 38,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  dropdownRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  dropdownBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  dropdownText: { fontSize: 12, color: colors.ink },
  narrowRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 2,
  },
  narrowText: { fontSize: 12, color: colors.mutedStrong },
  resetLink: { fontSize: 12, color: colors.ink, textDecorationLine: "underline" },
  emptyBox: {
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    padding: 12,
  },
  emptyBoxCenter: {
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    padding: 16,
    alignItems: "center",
    gap: 6,
  },
  emptyText: { fontSize: 13, color: colors.mutedStrong },
  legendRow: { flexDirection: "row", alignItems: "center", gap: 14 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  hostBadgeDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.hostBadge,
    borderWidth: 1.5,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  orgBadgeDot: {
    width: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: colors.sky,
    borderWidth: 1.5,
    borderColor: colors.ink,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeStar: { fontSize: 10, color: colors.ink },
  legendText: { fontSize: 12, color: colors.ink },
  rosterWhiteList: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    overflow: "hidden",
  },
  rosterRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  rowHost: { backgroundColor: colors.hostRow },
  rowOrg: { backgroundColor: colors.organizerRow },
  rosterRowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  playerName: { fontSize: 15, color: colors.ink },
  subMeta: { fontSize: 12, color: colors.mutedStrong, marginTop: 2 },
  rowMoreBtn: {
    width: 34,
    height: 30,
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  moreDots: { fontSize: 14, color: colors.ink },
  sheetList: { gap: 8 },
  sheetOption: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.divider,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sheetOptionActive: { borderColor: colors.ink, backgroundColor: colors.accentSoft },
  sheetOptionText: { fontSize: 14, color: colors.ink },
});
