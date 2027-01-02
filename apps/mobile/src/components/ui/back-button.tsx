import * as Haptics from "expo-haptics";
import { useRouter } from "expo-router";
import { Pressable, StyleSheet, View } from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { borders, colors, radii, touchTargets } from "@relly/design-tokens";
import { hardShadow } from "@/lib/hard-shadow";

export interface BackButtonProps {
  readonly label?: string;
  readonly onPress?: () => void;
}

/**
 * Single canonical back-navigation pill matching DESIGN.md:
 * white bordered pill (`minHeight: 44`, `2px` black border, `2px` interactive offset shadow).
 */
export function BackButton({ label = "Back", onPress }: BackButtonProps) {
  const router = useRouter();

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Back to ${label}`}
      style={styles.pressable}
      onPress={() => {
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        if (onPress) onPress();
        else router.back();
      }}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.pill,
            {
              boxShadow: pressed ? hardShadow(1) : hardShadow(2),
              transform: pressed
                ? [{ translateX: 1 }, { translateY: 1 }]
                : [{ translateX: 0 }, { translateY: 0 }],
            },
          ]}
        >
          <Text style={styles.chevron}>‹</Text>
          <Text style={styles.label}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressable: {
    alignSelf: "flex-start",
  },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: touchTargets.md,
    paddingHorizontal: 14,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  chevron: {
    fontSize: 22,
    fontFamily: "PlusJakartaSans_800ExtraBold",
    lineHeight: 22,
    color: colors.ink,
  },
  label: {
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 15,
    color: colors.ink,
  },
});
