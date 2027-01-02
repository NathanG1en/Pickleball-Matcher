import { useRouter, type Href } from "expo-router";
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import { colors } from "@relly/design-tokens";
import { BackButton, RellyText, Screen } from "@/components/ui";

/** The PWA's `AuthSplitLayout`: a back button, then the heading and form in the middle of the screen. */
export function AuthScreen({
  title,
  backHref,
  children,
}: {
  readonly title: string;
  /** Where Back goes when the screen was opened from a link. */
  readonly backHref: Href;
  readonly children: ReactNode;
}) {
  const router = useRouter();
  return (
    <Screen fill>
      <BackButton onPress={() => (router.canGoBack() ? router.back() : router.replace(backHref))} />
      <View style={styles.center}>
        <RellyText variant="display" accessibilityRole="header" style={styles.title}>
          {title.toUpperCase()}
        </RellyText>
        {children}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { marginVertical: "auto", paddingVertical: 16, gap: 18 },
  title: { fontSize: 38, lineHeight: 40, letterSpacing: -0.5, color: colors.ink, textAlign: "center" },
});
