import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import type { HomeGroup } from "@relly/api-client";
import { colors, radii } from "@relly/design-tokens";
import { Card, RellyText } from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";
import { PressBox } from "./press-box";

export function HomeGroups({ groups }: { readonly groups: readonly HomeGroup[] }) {
  const router = useRouter();
  if (groups.length === 0) return null;
  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <RellyText variant="extrabold" style={styles.title}>YOUR GROUPS</RellyText>
        <RellyText variant="bold" style={styles.count}>{`${groups.length} ${groups.length === 1 ? "group" : "groups"}`}</RellyText>
      </View>
      <View style={styles.list}>
        {groups.map((group) => (
          <PressBox
            key={group.id}
            shadow={2}
            style={styles.row}
            onPress={() => router.push({ pathname: "/g/[groupId]", params: { groupId: group.id } })}
          >
            <RellyText variant="display" style={styles.name}>{group.name}</RellyText>
            <View style={styles.open}><RellyText variant="bold" style={styles.openText}>Open →</RellyText></View>
          </PressBox>
        ))}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { padding: 20, gap: 12 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  title: { fontSize: 14, lineHeight: 20, letterSpacing: 0.84, color: colors.ink },
  count: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  list: { gap: 10 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 48,
    borderRadius: radii.control,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  name: { flex: 1, fontSize: 18, lineHeight: 22.5, color: colors.ink },
  open: {
    borderRadius: radii.control,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.warning,
    paddingHorizontal: 12,
    paddingVertical: 6,
    boxShadow: hardShadow(2.5),
  },
  openText: { fontSize: 12, lineHeight: 15, color: colors.ink },
});
