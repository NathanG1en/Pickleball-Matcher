import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors, spacing } from "@relly/design-tokens";
import { ArrowRightIcon, Button, RellyMascot, RellyText, Screen } from "@/components/ui";

/**
 * Signed-out Welcome screen mirroring `apps/web/src/app/(home)/page.tsx` (`03-home-public.png`):
 * centered Relly mascot on the dot-grid canvas with the lowercase `relly` wordmark,
 * tagline, lime `Sign In to Play →` primary button, and white `Create an Account` button.
 */
export default function WelcomeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <Screen scroll={false}>
      <View style={[styles.container, { paddingBottom: Math.max(insets.bottom, spacing.lg) }]}>
        <View style={styles.mascotWrap}>
          <RellyMascot pose="wave" size={176} idleLoopSegment={[45, 96]} />
        </View>

        <View style={styles.bottomBlock}>
          <View style={styles.brandBlock}>
            <RellyText variant="wordmark" style={styles.wordmark}>
              relly
            </RellyText>
            <RellyText variant="bold" style={styles.tagline}>
              Fair rounds. Fresh partners.
            </RellyText>
          </View>

          <View style={styles.actions}>
            <Button
              label="Sign In to Play"
              size="lg"
              rightIcon={<ArrowRightIcon size={18} color={colors.ink} />}
              onPress={() => router.push("/(auth)/login")}
            />
            <Button
              label="Create an Account"
              variant="secondary"
              size="lg"
              onPress={() => router.push("/(auth)/signup")}
            />
          </View>
          <View style={styles.quick}>
            <RellyText variant="bold" style={styles.quickText}>In a rush?</RellyText>
            <Pressable accessibilityRole="link" hitSlop={12} onPress={() => router.push("/quick-session")}>
              <RellyText variant="extrabold" style={styles.quickLink}>Start a Quick Session</RellyText>
            </Pressable>
          </View>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: "space-between",
  },
  mascotWrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingBottom: 24,
  },
  bottomBlock: {
    gap: 24,
  },
  brandBlock: {
    alignItems: "center",
    gap: 6,
  },
  wordmark: {
    fontSize: 52,
    lineHeight: 56,
    letterSpacing: -2.2,
    color: colors.ink,
    textAlign: "center",
  },
  tagline: {
    fontSize: 16,
    lineHeight: 22,
    color: colors.mutedStrong,
    textAlign: "center",
  },
  actions: {
    gap: 12,
  },
  quick: { flexDirection: "row", justifyContent: "center", gap: 6 },
  quickText: { fontSize: 14, color: colors.mutedStrong },
  quickLink: { fontSize: 14, color: colors.ink, textDecorationLine: "underline" },
});
