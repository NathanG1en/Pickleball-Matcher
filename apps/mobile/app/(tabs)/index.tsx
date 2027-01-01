import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";
import { SafeAreaView } from "react-native-safe-area-context";

import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Button, Card, RellyMascot, RellyText, Screen, TextField } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

export default function GroupsHomeScreen() {
  const { api } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showCreate, setShowCreate] = useState(false);
  const [groupName, setGroupName] = useState("");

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

  const groups = groupsQuery.data?.groups ?? [];

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={groupsQuery.isRefetching}
            onRefresh={() => void groupsQuery.refetch()}
          />
        }
      >
        <View style={styles.headerRow}>
          <View style={styles.brandRow}>
            <RellyMascot pose="wave" size="xs" />
            <RellyText variant="wordmark" style={styles.wordmark}>
              relly
            </RellyText>
          </View>
          <Button
            label={showCreate ? "Cancel" : "New Group"}
            variant={showCreate ? "secondary" : "primary"}
            size="sm"
            onPress={() => setShowCreate((v) => !v)}
          />
        </View>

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

        {groups.length === 0 && !groupsQuery.isLoading ? (
          <Card>
            <Text style={styles.emptyTitle}>No groups yet</Text>
            <Text style={styles.emptyBody}>Create your first group to start running rounds.</Text>
          </Card>
        ) : null}

        {groups.map((group) => (
          <Pressable
            key={group.id}
            accessibilityRole="button"
            onPress={() =>
              router.push({ pathname: "/g/[groupId]", params: { groupId: group.id } })
            }
            style={({ pressed }) => [
              styles.groupPressable,
              {
                boxShadow: pressed ? "1px 1px 0px #000000" : "3px 3px 0px #000000",
                transform: pressed
                  ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                  : [{ translateX: 0 }, { translateY: 0 }],
              },
            ]}
          >
            <View style={styles.groupHeader}>
              <Text style={styles.groupName}>{group.name}</Text>
              {group.activeSession ? (
                <View style={styles.livePill}>
                  <Text style={styles.liveText}>LIVE</Text>
                </View>
              ) : null}
            </View>
            <Text style={styles.meta}>
              {group.playerCount} {group.playerCount === 1 ? "player" : "players"}
              {group.isHost ? " · Host" : ""}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  wordmark: {
    fontSize: 32,
    color: colors.ink,
  },
  createCard: {
    gap: spacing.md,
  },
  emptyTitle: {
    fontSize: 18,
    fontFamily: "PlusJakartaSans_800ExtraBold",
    color: colors.ink,
  },
  emptyBody: {
    marginTop: spacing.xs,
    fontSize: 14,
    fontFamily: "PlusJakartaSans_600SemiBold",
    color: colors.mutedStrong,
  },
  groupPressable: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  groupName: {
    fontSize: 18,
    fontFamily: "PlusJakartaSans_800ExtraBold",
    color: colors.ink,
    flex: 1,
  },
  livePill: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  liveText: {
    fontSize: 11,
    fontFamily: "PlusJakartaSans_800ExtraBold",
    color: colors.ink,
  },
  meta: {
    fontSize: 14,
    fontFamily: "PlusJakartaSans_600SemiBold",
    color: colors.mutedStrong,
  },
});
