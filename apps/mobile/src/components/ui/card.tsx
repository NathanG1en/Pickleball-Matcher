import { StyleSheet, View, type ViewProps } from "react-native";

import { borders, colors, radii, spacing } from "@relly/design-tokens";

export interface CardProps extends ViewProps {
  /** Warm cream for top-level cards, pure white for inset boxes (DESIGN.md). */
  readonly tone?: "surface" | "white";
}

/**
 * Static neobrutalist card: crisp black border, zero dropshadow.
 */
export function Card({ tone = "surface", style, ...rest }: CardProps) {
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: tone === "white" ? colors.white : colors.surface },
        style,
      ]}
      {...rest}
    />
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    padding: spacing.lg,
  },
});
