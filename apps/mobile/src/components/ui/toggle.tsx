import { Pressable, StyleSheet, View } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";

export interface ToggleProps {
  readonly value: boolean;
  readonly onChange: () => void;
  readonly accessibilityLabel: string;
  readonly disabled?: boolean;
  readonly size?: "md" | "lg";
}

const SIZES = {
  md: { width: 44, height: 24, knob: 16 },
  lg: { width: 48, height: 28, knob: 20 },
} as const;

/** The PWA's on/off switch: a lime track with a black knob. */
export function Toggle({ value, onChange, accessibilityLabel, disabled = false, size = "md" }: ToggleProps) {
  const { width, height, knob } = SIZES[size];
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      disabled={disabled}
      hitSlop={10}
      onPress={onChange}
    >
      <View
        style={[
          styles.track,
          { width, height, backgroundColor: value ? colors.accent : colors.divider },
          disabled && styles.disabled,
        ]}
      >
        <View
          style={{
            width: knob,
            height: knob,
            borderRadius: radii.pill,
            backgroundColor: colors.ink,
            marginLeft: value ? width - knob - 2 * borders.default - 2 : 2,
          }}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    justifyContent: "center",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
  },
  disabled: { opacity: 0.5 },
});
