import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { colors, radii } from "@relly/design-tokens";
import { BoltIcon, ChevronRightIcon, GroupsIcon, PlayersIcon, RellyText } from "@/components/ui";
import { ShuffleIcon } from "@/components/sessions/session-icons";
import { PressBox } from "./press-box";

const ACTIONS = [
  { title: "FIND GROUPS", description: "Discover recurring pickleball groups and join rosters.", href: "/(tabs)/groups", color: colors.warning, Icon: GroupsIcon },
  { title: "FIND PLAYERS", description: "Search players by name or @username.", href: "/(tabs)/players", color: colors.accent, Icon: PlayersIcon },
  { title: "CREATE A GROUP", description: "Invite members and track your sessions.", href: "/(tabs)/groups", color: colors.sky, Icon: BoltIcon },
  { title: "QUICK SESSION", description: "Fair rounds for a pickup game. Works offline.", href: "/quick-session", color: colors.emerald, Icon: ShuffleIcon },
] as const;

export function HomeActions() {
  const router = useRouter();
  return (
    <View style={styles.stack}>
      {ACTIONS.map(({ title, description, href, color, Icon }) => (
        <PressBox key={title} style={styles.card} onPress={() => router.push(href)}>
          <View style={styles.row}>
            <View style={[styles.icon, { backgroundColor: color }]}><Icon size={20} color={colors.ink} strokeWidth={2.5} /></View>
            <RellyText variant="display" style={styles.title}>{title}</RellyText>
            <ChevronRightIcon size={20} color={colors.ink} />
          </View>
          <RellyText style={styles.description}>{description}</RellyText>
        </PressBox>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  stack: { gap: 16 },
  card: { borderRadius: radii.card, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.surface, padding: 20 },
  row: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: { width: 40, height: 40, borderRadius: radii.control, borderWidth: 2, borderColor: colors.ink, alignItems: "center", justifyContent: "center" },
  title: { flex: 1, fontSize: 24, lineHeight: 30, color: colors.ink },
  description: { fontSize: 12, lineHeight: 19.5, marginTop: 12, color: colors.mutedStrong },
});
