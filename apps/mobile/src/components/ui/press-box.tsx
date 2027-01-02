import type { ReactNode } from "react";
import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";
import { hardShadow } from "@/lib/hard-shadow";

export interface PressBoxProps extends Omit<PressableProps, "style" | "children"> {
  /** Size of the offset shadow; 0 for a flat control. */
  readonly offset?: number;
  /** The box itself: size, color, border, padding. */
  readonly style?: StyleProp<ViewStyle>;
  /** The touch area around the box, for flex sizing. */
  readonly outerStyle?: StyleProp<ViewStyle>;
  readonly children: ReactNode;
}

/** A bordered white box that sinks into its offset shadow when pressed. `Button` covers labelled actions. */
export function PressBox({ offset = 2, style, outerStyle, disabled, children, accessibilityState, ...rest }: PressBoxProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled), ...accessibilityState }}
      disabled={disabled}
      style={outerStyle}
      {...rest}
    >
      {({ pressed }) => {
        const sunk = pressed && offset > 0 ? offset / 2 : 0;
        return (
          <View
            style={[
              styles.box,
              style,
              offset > 0 && { boxShadow: hardShadow(pressed ? offset / 2 : offset) },
              disabled && styles.disabled,
              { transform: [{ translateX: sunk }, { translateY: sunk }] },
            ]}
          >
            {children}
          </View>
        );
      }}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.white,
  },
  disabled: { opacity: 0.45 },
});
