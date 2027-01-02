import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Card, RellyText } from "@/components/ui";

/** A titled quick session card, with an optional count on the right. */
export function QuickSection({
  title,
  count,
  style,
  children,
}: {
  readonly title: string;
  readonly count?: string;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: ReactNode;
}) {
  return (
    <Card style={[styles.card, style]}>
      <View style={styles.heading}>
        <RellyText variant="display" accessibilityRole="header" style={styles.title}>{title}</RellyText>
        {count ? <RellyText variant="bold" style={styles.count}>{count}</RellyText> : null}
      </View>
      {children}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.lg, padding: 20, borderWidth: borders.heavy, borderRadius: radii.sheet },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md },
  title: { flexShrink: 1, fontSize: 24, lineHeight: 30, textTransform: "uppercase", color: colors.ink },
  count: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
});
