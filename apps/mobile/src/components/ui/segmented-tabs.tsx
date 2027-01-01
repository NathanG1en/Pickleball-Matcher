import * as Haptics from "expo-haptics";
import { Pressable, StyleSheet, View } from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { borders, colors, radii, spacing } from "@relly/design-tokens";

export interface SegmentedTabOption<T extends string> {
  readonly value: T;
  readonly label: string;
}

export interface SegmentedTabsProps<T extends string> {
  readonly options: readonly SegmentedTabOption<T>[];
  readonly value: T;
  readonly onChange: (value: T) => void;
}

/**
 * Shared Relly segmented tab bar matching DESIGN.md:
 * white bordered container, solid black active pill with lime text.
 */
export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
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
            style={[styles.tab, active && styles.tabActive]}
          >
            <Text style={[styles.label, active && styles.labelActive]}>{option.label}</Text>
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
