import type { ReactNode } from "react";
import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, View } from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { borders, colors, radii, spacing } from "@relly/design-tokens";

export interface SegmentedTabOption<T extends string> {
  readonly value: T;
  readonly label: string;
  /** Small icon before the label. */
  readonly icon?: ReactNode;
}

export interface SegmentedTabsProps<T extends string> {
  readonly options: readonly SegmentedTabOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
  /** `accent` is the compact lime style web uses for in-card choices. Defaults to `ink`. */
  readonly tone?: "ink" | "accent";
}

/**
 * Shared Relly segmented tab bar matching DESIGN.md:
 * white bordered container, solid black active pill with lime text.
 */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  tone = "ink",
}: SegmentedTabsProps<T>) {
  return (
    <View style={styles.container} accessibilityRole="tablist">
      {options.map((option) => {
        const active = option.value === value;
        return (
          <Pressable
            key={option.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => {
              if (!active) {
                void Haptics.selectionAsync();
                onChange(option.value);
              }
            }}
            style={[
              styles.tab,
              tone === "accent" && styles.tabAccent,
              active && (tone === "accent" ? styles.tabAccentActive : styles.tabActive),
            ]}
          >
            {option.icon}
            <Text
              style={[
                styles.label,
                tone === "accent" && styles.labelAccent,
                active && (tone === "accent" ? styles.labelAccentActive : styles.labelActive),
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: "row",
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: 3,
    gap: spacing.xs,
  },
  tab: {
    flex: 1,
    minHeight: 38,
    borderRadius: 9,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.sm,
  },
  tabAccent: {
    flexDirection: "row",
    gap: 6,
    minHeight: 28,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "transparent",
  },
  tabAccentActive: {
    backgroundColor: colors.accent,
    borderColor: colors.ink,
  },
  labelAccent: {
    fontSize: 12,
    color: colors.mutedStrong,
  },
  labelAccentActive: {
    fontFamily: "PlusJakartaSans_800ExtraBold",
    color: colors.ink,
  },
  tabActive: {
    backgroundColor: colors.ink,
  },
  label: {
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 14,
    color: colors.ink,
  },
  labelActive: {
    color: colors.accent,
  },
});
