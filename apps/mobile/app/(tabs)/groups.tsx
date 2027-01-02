import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Button, Card, RellyText, Screen, TextField } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

export default function GroupsTabScreen() {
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
    <Screen>
      <View style={styles.headerRow}>
        <RellyText variant="display" style={styles.title}>
          GROUPS
        </RellyText>
        <Button
          label={showCreate ? "Cancel" : "+ New Group"}
          variant={showCreate ? "secondary" : "primary"}
          size="sm"
          onPress={() => setShowCreate((v) => !v)}
        />
      </View>

      {showCreate ? (
        <Card style={styles.card}>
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

      <Card style={styles.card}>
        <View style={styles.sectionHeader}>
          <RellyText variant="extrabold" style={styles.sectionTitle}>
            Your groups
          </RellyText>
          <RellyText variant="bold" style={styles.meta}>
            {groups.length} {groups.length === 1 ? "group" : "groups"}
          </RellyText>
        </View>

        {groups.length === 0 ? (
          <RellyText variant="body" style={styles.meta}>
            No groups yet. Create one to start playing.
          </RellyText>
        ) : (
          <View style={styles.list}>
            {groups.map((group) => (
              <Pressable
                key={group.id}
                accessibilityRole="button"
                onPress={() =>
                  router.push({ pathname: "/g/[groupId]", params: { groupId: group.id } })
                }
                style={({ pressed }) => [
                  styles.groupRow,
                  {
                    boxShadow: pressed ? "1px 1px 0px #000000" : "2px 2px 0px #000000",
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
                    {group.playerCount} {group.playerCount === 1 ? "player" : "players"}
                    {group.isHost ? " · Host" : ""}
                  </RellyText>
                </View>
                <View style={styles.openPill}>
                  <RellyText variant="bold" style={styles.openPillText}>
                    Open →
                  </RellyText>
                </View>
              </Pressable>
            ))}
          </View>
        )}
      </Card>

      <Button
        label="Quick Offline Play →"
        variant="secondary"
        onPress={() => router.push("/(tabs)/quick-session")}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontSize: 34, lineHeight: 36, color: colors.ink },
  card: { gap: spacing.md },
  sectionHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  sectionTitle: { fontSize: 15, color: colors.ink },
  meta: { fontSize: 12, color: colors.mutedStrong },
  list: { gap: 10 },
  groupRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  flex: { flex: 1 },
  groupName: { fontSize: 20, lineHeight: 22, color: colors.ink },
  openPill: {
    backgroundColor: colors.warning,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    paddingHorizontal: 12,
    paddingVertical: 6,
    boxShadow: "2px 2px 0px #000000",
  },
  openPillText: { fontSize: 13, color: colors.ink },
});
