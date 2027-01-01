import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Svg, { Circle, Defs, Pattern, Rect } from "react-native-svg";

import { colors, spacing } from "@relly/design-tokens";

export interface ScreenProps {
  readonly children: ReactNode;
  readonly scroll?: boolean;
  readonly onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}

/**
 * Relly page canvas with the signature subtle dot-grid background matching
 * `apps/web/src/app/globals.css` (`#f7f4ee` + crisp dot pattern).
 */
export function Screen({ children, scroll = true, onScroll }: ScreenProps) {
  const content = scroll ? (
    <ScrollView
      contentContainerStyle={styles.scrollContent}
      keyboardShouldPersistTaps="handled"
      onScroll={onScroll}
      scrollEventThrottle={16}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={styles.content}>{children}</View>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top", "left", "right"]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%">
          <Defs>
            <Pattern id="rellyDots" width="20" height="20" patternUnits="userSpaceOnUse">
              <Circle cx="2" cy="2" r="1" fill="#000000" fillOpacity={0.07} />
            </Pattern>
          </Defs>
          <Rect width="100%" height="100%" fill="url(#rellyDots)" />
        </Svg>
      </View>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {content}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: colors.canvas,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  content: {
    flex: 1,
    padding: spacing.lg,
    gap: spacing.lg,
  },
});
