import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { borders, colors, spacing } from "@relly/design-tokens";

/**
 * The bar that stays at the bottom of a page, like `session-fixed-action-bar` on web. Render it
 * after `Screen` inside a `flex: 1` view, so the page scrolls above it.
 */
export function BottomActionBar({
  notice,
  style,
  children,
}: {
  /** A full-width strip above the actions, such as why the button is disabled. */
  readonly notice?: ReactNode;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: ReactNode;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={styles.bar}>
      {notice}
      <View style={[styles.row, { paddingBottom: Math.max(spacing.md, insets.bottom) }, style]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    backgroundColor: colors.surface,
    borderTopWidth: borders.default,
    borderTopColor: colors.ink,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
  },
});
