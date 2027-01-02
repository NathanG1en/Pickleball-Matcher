import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { ApiClientError, type DiscoverGroupItem } from "@relly/api-client";
import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import {
  Button,
  Card,
  ChevronRightIcon,
  MobileScrollIconButton,
  PageHeader,
  PlusIcon,
  RellyMascot,
  RellyText,
  Screen,
  SearchIcon,
  TextField,
  XIcon,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

function RoleBadge({ role }: { readonly role: DiscoverGroupItem["role"] }) {
  if (!role) return null;
  const label = role === "host" ? "Host" : role === "organizer" ? "Organizer" : "Member";
  const bgStyle =
    role === "host"
      ? styles.roleHost
      : role === "organizer"
        ? styles.roleOrganizer
        : styles.roleMember;
  return (
    <View style={[styles.roleBadge, bgStyle]}>
      <RellyText variant="bold" style={styles.roleBadgeText}>
        {label}
      </RellyText>
    </View>
  );
}

/**
 * 1:1 match of `apps/web/src/app/(app)/players/groups/page.tsx` + `PublicGroupList`:
 * `FIND A GROUP` + lime `+ Create Group`, search bar, `[ All | My Groups ]` pill toggle,
 * and shadowed group cards with Host/Organizer/Member badge + chevron (or black `Join` CTA).
 */
export default function GroupsTabScreen() {
  const { api } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "mine">("all");
  const [joiningId, setJoiningId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);

  const discoverQuery = useQuery({
    queryKey: ["groups-discover"],
    queryFn: () => api.groups.discover(""),
  });

  const createGroup = useMutation({
    mutationFn: (name: string) => api.groups.create({ name }),
    onSuccess: (res) => {
      setGroupName("");
      setShowCreate(false);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ["groups-discover"] });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      router.push({ pathname: "/g/[groupId]", params: { groupId: res.group.id } });
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not create group.");
    },
  });

  const joinGroup = useMutation({
    mutationFn: (groupId: string) => api.groups.join(groupId),
    onMutate: (groupId) => {
      setJoiningId(groupId);
      setError(null);
    },
    onSuccess: (_res, groupId) => {
      void queryClient.invalidateQueries({ queryKey: ["groups-discover"] });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not join group.");
    },
    onSettled: () => setJoiningId(null),
  });

  const trimmedQuery = search.trim().toLowerCase();

  const filteredGroups = useMemo(() => {
    const list = discoverQuery.data?.groups ?? [];
    return list.filter((group) => {
      if (filter === "mine" && group.role === null) return false;
      if (trimmedQuery && !group.name.toLowerCase().includes(trimmedQuery)) return false;
      return true;
    });
  }, [discoverQuery.data?.groups, filter, trimmedQuery]);

  return (
    <Screen
      scrollHeader={{
        align: "left",
        title: "Find a group",
        onSearch: () => searchRef.current?.focus(),
        searchLabel: "Jump to group search",
        rightSlot: (
          <MobileScrollIconButton
            variant="accent"
            accessibilityLabel="Create group"
            onPress={() => setShowCreate(true)}
          >
            <PlusIcon size={16} color={colors.ink} strokeWidth={2.6} />
          </MobileScrollIconButton>
        ),
      }}
    >
      <PageHeader style={styles.headerRow}>
        <RellyText variant="display" style={styles.title}>
          FIND A GROUP
        </RellyText>
        <Button
          label={showCreate ? "Cancel" : "+ Create Group"}
          variant={showCreate ? "secondary" : "primary"}
          size="sm"
          onPress={() => setShowCreate((v) => !v)}
        />
      </PageHeader>

      {error ? (
        <View style={styles.alert}>
          <RellyText variant="bold" style={styles.alertText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      {showCreate ? (
        <Card style={styles.createCard}>
          <TextField
            label="Group name"
            value={groupName}
            onChangeText={setGroupName}
            placeholder="Tuesday Night Courts"
          />
          <Button
            label="Create Group"
            loading={createGroup.isPending}
            disabled={!groupName.trim()}
            onPress={() => createGroup.mutate(groupName.trim())}
          />
        </Card>
      ) : null}

      <View style={styles.searchBox}>
        <SearchIcon size={18} color={colors.muted} />
        <TextInput
          ref={searchRef}
          value={search}
          onChangeText={setSearch}
          placeholder="Search by group name"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          style={styles.searchInput}
        />
        {search.length > 0 ? (
          <Pressable
            onPress={() => setSearch("")}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
          >
            <XIcon size={16} color={colors.mutedStrong} />
          </Pressable>
        ) : null}
      </View>

      <View style={styles.pillToggle}>
        <Pressable onPress={() => setFilter("all")} accessibilityRole="tab">
          <View style={[styles.pillItem, filter === "all" && styles.pillItemActive]}>
            <RellyText variant="bold" style={styles.pillText}>
              All
            </RellyText>
          </View>
        </Pressable>
        <Pressable onPress={() => setFilter("mine")} accessibilityRole="tab">
          <View style={[styles.pillItem, filter === "mine" && styles.pillItemActive]}>
            <RellyText variant="bold" style={styles.pillText}>
              My Groups
            </RellyText>
          </View>
        </Pressable>
      </View>

      {filteredGroups.length === 0 ? (
        <Card style={styles.emptyCard}>
          <RellyMascot pose={filter === "mine" && !trimmedQuery ? "wave" : "confused"} size="md" />
          <RellyText variant="display" style={styles.emptyTitle}>
            {trimmedQuery
              ? `No groups match “${search.trim()}”`
              : filter === "mine"
                ? "No groups joined yet"
                : "No public groups yet"}
          </RellyText>
          <RellyText variant="body" style={styles.emptyDesc}>
            {trimmedQuery
              ? "Try another name or clear the search."
              : filter === "mine"
                ? "Switch to All to discover public groups."
                : "Ask your organizer for an invite link."}
          </RellyText>
          <View style={styles.emptyActions}>
            {trimmedQuery ? (
              <Button label="Clear search" variant="secondary" size="sm" onPress={() => setSearch("")} />
            ) : null}
            {filter === "mine" ? (
              <Button
                label={trimmedQuery ? "Show all groups" : "Discover groups"}
                variant="dark"
                size="sm"
                onPress={() => setFilter("all")}
              />
            ) : null}
          </View>
        </Card>
      ) : (
        <View style={styles.list}>
          {filteredGroups.map((group) => {
            const isMemberOrHost = group.role !== null;
            return (
              <Pressable
                key={group.id}
                accessibilityRole="button"
                accessibilityLabel={`View ${group.name}`}
                onPress={() =>
                  router.push({ pathname: "/g/[groupId]", params: { groupId: group.id } })
                }
              >
                {({ pressed }) => (
                  <View
                    style={[
                      styles.groupCard,
                      {
                        boxShadow: pressed ? hardShadow(1) : hardShadow(3),
                        transform: pressed
                          ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                          : [{ translateX: 0 }, { translateY: 0 }],
                      },
                    ]}
                  >
                    <View style={styles.flex}>
                      <View style={styles.nameRow}>
                        <RellyText variant="display" style={styles.groupName} numberOfLines={2}>
                          {group.name}
                        </RellyText>
                        <RoleBadge role={group.role} />
                      </View>
                      <RellyText variant="bold" style={styles.meta}>
                        {group.playerCount} active {group.playerCount === 1 ? "player" : "players"}
                      </RellyText>
                    </View>

                    {isMemberOrHost ? (
                      <ChevronRightIcon size={20} color={colors.mutedStrong} strokeWidth={2.5} />
                    ) : (
                      <Pressable
                        disabled={joiningId !== null}
                        accessibilityRole="button"
                        onPress={(e) => {
                          e.stopPropagation();
                          joinGroup.mutate(group.id);
                        }}
                      >
                        {({ pressed: btnPressed }) => (
                          <View
                            style={[
                              styles.joinBtn,
                              joiningId !== null && styles.joinBtnDisabled,
                              {
                                boxShadow:
                                  joiningId !== null
                                    ? undefined
                                    : btnPressed
                                      ? hardShadow(1)
                                      : hardShadow(2),
                                transform:
                                  btnPressed && joiningId === null
                                    ? [{ translateX: 1 }, { translateY: 1 }]
                                    : [{ translateX: 0 }, { translateY: 0 }],
                              },
                            ]}
                          >
                            <RellyText variant="bold" style={styles.joinBtnText}>
                              {joiningId === group.id ? "Joining…" : "Join"}
                            </RellyText>
                          </View>
                        )}
                      </Pressable>
                    )}
                  </View>
                )}
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  title: {
    fontSize: 34,
    lineHeight: 36,
    color: colors.ink,
  },
  alert: {
    backgroundColor: colors.danger,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  alertText: {
    fontSize: 13,
    color: colors.ink,
  },
  createCard: {
    gap: spacing.md,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: hardShadow(2),
  },
  searchInput: {
    flex: 1,
    minHeight: 44,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  pillToggle: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    padding: 3,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    gap: 4,
  },
  pillItem: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: 8,
  },
  pillItemActive: {
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  pillText: {
    fontSize: 13,
    color: colors.ink,
  },
  emptyCard: {
    paddingVertical: spacing.xl,
    alignItems: "center",
    gap: 8,
  },
  emptyTitle: {
    fontSize: 22,
    color: colors.ink,
    textAlign: "center",
  },
  emptyDesc: {
    fontSize: 13,
    color: colors.mutedStrong,
    textAlign: "center",
  },
  emptyActions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    gap: 8,
    marginTop: 4,
  },
  list: {
    gap: 12,
  },
  groupCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  flex: {
    flex: 1,
    gap: 4,
  },
  nameRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  groupName: {
    fontSize: 21,
    lineHeight: 24,
    color: colors.ink,
  },
  roleBadge: {
    borderRadius: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  roleHost: {
    backgroundColor: colors.warning,
  },
  roleOrganizer: {
    backgroundColor: colors.organizerRowHover,
  },
  roleMember: {
    backgroundColor: colors.accent,
  },
  roleBadgeText: {
    fontSize: 11,
    color: colors.ink,
  },
  meta: {
    fontSize: 12,
    color: colors.mutedStrong,
  },
  joinBtn: {
    backgroundColor: colors.ink,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  joinBtnDisabled: {
    backgroundColor: colors.disabledBg,
    borderColor: colors.disabledBorder,
  },
  joinBtnText: {
    fontSize: 13,
    color: colors.white,
  },
});
