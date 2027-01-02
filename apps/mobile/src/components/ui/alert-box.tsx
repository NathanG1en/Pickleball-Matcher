import { StyleSheet, View } from "react-native";

import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { RellyText } from "./relly-text";

export interface AlertBoxProps {
  readonly children: string;
  readonly variant?: "danger" | "success";
}

/** An inline message above a form, matching the PWA's `Alert` without its shadow: it isn't clickable. */
export function AlertBox({ children, variant = "danger" }: AlertBoxProps) {
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.box, { backgroundColor: variant === "success" ? colors.accent : colors.danger }]}
    >
      <RellyText variant="bold" style={styles.text}>
        {children}
      </RellyText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  text: { fontSize: 14, lineHeight: 20, color: colors.ink, textAlign: "center" },
});
