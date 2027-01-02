import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useRef, useState, type ComponentRef } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import {
  Button,
  Card,
  MobileScrollIconButton,
  PageHeader,
  PlayersIcon,
  PlusIcon,
  RellyText,
  Screen,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";

/**
 * 1:1 match of `apps/web/src/app/(app)/players/groups/page.tsx` (`04-groups.png`):
 * `FIND A GROUP` + lime `+ Create Group`, search input with magnifying glass,
 * `[ All ] [ My Groups ]` pill toggle, and shadowed white group cards with black pill CTA.
 */
export default function GroupsTabScreen() {
  const { api } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [search, setSearch] = useState("");
  const searchRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [filter, setFilter] = useState<"all" | "mine">("all");

  const groupsQuery = useQuery({
    queryKey: ["groups"],
    queryFn: () => api.groups.list(),
  });

  const createGroup = useMutation({
    mutationFn: (name: string) => api.groups.create({ name }),
    onSuccess: () => {
      setGroupName("");
      setShowCreate(false);
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
    },
  });

  const filteredGroups = useMemo(() => {
    const list = groupsQuery.data?.groups ?? [];
    const q = search.trim().toLowerCase();
    return list.filter((g) => (q ? g.name.toLowerCase().includes(q) : true));
  }, [groupsQuery.data?.groups, search]);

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
        <PlayersIcon size={18} color={colors.muted} />
        <TextInput
          ref={searchRef}
          value={search}
          onChangeText={setSearch}
          placeholder="Search by group name"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          style={styles.searchInput}
        />
      </View>

      <View style={styles.pillToggle}>
        <Pressable onPress={() => setFilter("all")} accessibilityRole="button">
          <View style={[styles.pillItem, filter === "all" && styles.pillItemActive]}>
            <RellyText variant="bold" style={styles.pillText}>
              All
            </RellyText>
          </View>
        </Pressable>
        <Pressable onPress={() => setFilter("mine")} accessibilityRole="button">
          <View style={[styles.pillItem, filter === "mine" && styles.pillItemActive]}>
            <RellyText variant="bold" style={styles.pillText}>
              My Groups
            </RellyText>
          </View>
        </Pressable>
      </View>

      {filteredGroups.length === 0 ? (
        <Card style={styles.emptyCard}>
          <RellyText variant="body" style={styles.meta}>
            No groups found. Create one to start playing.
          </RellyText>
        </Card>
      ) : (
        <View style={styles.list}>
          {filteredGroups.map((group) => (
            <Pressable
              key={group.id}
              accessibilityRole="button"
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
                    <RellyText variant="display" style={styles.groupName}>
                      {group.name}
                    </RellyText>
                    <RellyText variant="body" style={styles.meta}>
                      {group.playerCount} active {group.playerCount === 1 ? "player" : "players"}
                    </RellyText>
                  </View>
                  <View style={styles.actionPill}>
                    <RellyText variant="bold" style={styles.actionPillText}>
                      Open
                    </RellyText>
                  </View>
                </View>
              )}
            </Pressable>
          ))}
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
  createCard: {
    gap: spacing.md,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 50,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: hardShadow(2),
  },
  searchInput: {
    flex: 1,
    minHeight: 46,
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
    paddingVertical: spacing.lg,
  },
  list: {
    gap: 12,
  },
  groupCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 18,
    paddingHorizontal: 16,
    paddingVertical: 16,
  },
  flex: {
    flex: 1,
    gap: 3,
  },
  groupName: {
    fontSize: 22,
    lineHeight: 24,
    color: colors.ink,
  },
  meta: {
    fontSize: 13,
    color: colors.mutedStrong,
  },
  actionPill: {
    backgroundColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  actionPillText: {
    fontSize: 14,
    color: colors.white,
  },
});
