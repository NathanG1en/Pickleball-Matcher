import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import type { HomeResponse } from "@relly/api-client";
import { colors, radii } from "@relly/design-tokens";
import { RellyMascot, RellyText } from "@/components/ui";
import { PressBox } from "./press-box";

/** Relly with a line about the player's week, above the signed-in account. */
export function HomeHero({ prompt, username }: { readonly prompt: HomeResponse["heroPrompt"] | undefined; readonly username: string | undefined }) {
  const router = useRouter();
  const pose = prompt?.pose ?? "wave";
  return (
    <View style={styles.card}>
      <View style={styles.centre}>
        <RellyMascot pose={pose} size="lg" idleLoopSegment={pose === "wave" ? WAVE_IDLE : undefined} />
        <RellyText variant="bold" style={styles.prompt}>
          {prompt?.prefix ? <RellyText variant="extrabold" style={styles.prefix}>{`${prompt.prefix} `}</RellyText> : null}
          {prompt?.text ?? " "}
        </RellyText>
      </View>
      {username ? (
        <View style={styles.footer}>
          <View style={styles.identity}>
            <View style={styles.initial}>
              <RellyText variant="display" style={styles.initialText}>{username.charAt(0).toUpperCase()}</RellyText>
            </View>
            <View style={styles.names}>
              <RellyText variant="bold" style={styles.playingAs}>Playing as</RellyText>
              <RellyText variant="bold" numberOfLines={1} style={styles.username}>@{username}</RellyText>
            </View>
          </View>
          <PressBox shadow={2.5} style={styles.profileButton} onPress={() => router.push("/(tabs)/profile")}>
            <RellyText variant="bold" style={styles.profileText}>View Profile →</RellyText>
          </PressBox>
        </View>
      ) : null}
    </View>
  );
}

const WAVE_IDLE = [45, 96] as const;

const styles = StyleSheet.create({
  card: { borderRadius: radii.sheet, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.surface, padding: 20, gap: 16 },
  centre: { alignItems: "center", gap: 4 },
  prompt: { minHeight: 20, fontSize: 14, lineHeight: 20, textAlign: "center", color: colors.mutedStrong },
  prefix: { color: colors.ink },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12, paddingTop: 6, paddingHorizontal: 4 },
  identity: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
  initial: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  initialText: { fontSize: 14, color: colors.ink },
  names: { flex: 1 },
  playingAs: { fontSize: 12, lineHeight: 12, color: colors.mutedStrong },
  username: { fontSize: 14, lineHeight: 17.5, marginTop: 2, color: colors.ink },
  profileButton: { borderRadius: radii.control, borderWidth: 2, borderColor: colors.ink, backgroundColor: colors.accent, paddingHorizontal: 14, paddingVertical: 8 },
  profileText: { fontSize: 14, lineHeight: 17.5, color: colors.ink },
});
