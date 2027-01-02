import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { colors, radii } from "@relly/design-tokens";
import { ArrowRightIcon, RellyText } from "@/components/ui";

/** The bordered list at the top of Home, used for live sessions and court polls. */
export function HomeBanner({ title, dotColor, borderWidth, children }: {
  readonly title: string;
  readonly dotColor: string;
  readonly borderWidth: number;
  readonly children: ReactNode;
}) {
  return (
    <View style={[styles.card, { borderWidth }]}>
      <View style={styles.header}>
        <View style={[styles.dot, { backgroundColor: dotColor }]} />
        <RellyText variant="extrabold" style={styles.title}>{title}</RellyText>
      </View>
      {children}
    </View>
  );
}

export function HomeBannerRow({ first, action, onPress, children }: {
  readonly first: boolean;
  readonly action: string;
  readonly onPress: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress}>
      {({ pressed }) => (
        <View style={[styles.row, first ? null : styles.rowBorder, pressed ? styles.rowPressed : null]}>
          <View style={styles.body}>{children}</View>
          <View style={styles.pill}>
            <RellyText variant="bold" style={styles.pillText}>{action}</RellyText>
            <ArrowRightIcon size={14} color={colors.accent} />
          </View>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radii.card, borderColor: colors.ink, backgroundColor: colors.white, overflow: "hidden" },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  dot: { width: 10, height: 10, borderRadius: 5, borderWidth: 1, borderColor: colors.ink },
  title: { fontSize: 11, lineHeight: 16.5, letterSpacing: 0.55, color: colors.mutedStrong },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: colors.white,
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowPressed: { backgroundColor: colors.surfaceSubtle },
  body: { flex: 1 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: colors.ink,
  },
  pillText: { fontSize: 12, lineHeight: 16, color: colors.accent },
});
