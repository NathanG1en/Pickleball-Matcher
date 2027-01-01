import * as Haptics from "expo-haptics";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { borders, colors, radii, touchTargets } from "@relly/design-tokens";

export type ButtonVariant = "primary" | "secondary" | "dark" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends Omit<PressableProps, "style" | "children"> {
  readonly label: string;
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly loading?: boolean;
  readonly haptic?: boolean;
  readonly style?: StyleProp<ViewStyle>;
}

const VARIANT_BG: Record<ButtonVariant, string> = {
  primary: colors.accent,
  secondary: colors.white,
  dark: colors.ink,
  danger: colors.danger,
  ghost: "transparent",
};

const VARIANT_TEXT: Record<ButtonVariant, string> = {
  primary: colors.ink,
  secondary: colors.ink,
  dark: colors.white,
  danger: colors.ink,
  ghost: colors.ink,
};

export function Button({
  label,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  haptic = true,
  onPress,
  style,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const isGhost = variant === "ghost";
  const minHeight = touchTargets[size];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      onPress={(event) => {
        if (haptic && !isDisabled) {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        onPress?.(event);
      }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight,
          backgroundColor: isDisabled ? colors.disabledBg : VARIANT_BG[variant],
          borderWidth: isGhost ? 0 : borders.default,
          borderColor: isDisabled ? colors.disabledBorder : colors.ink,
          boxShadow:
            isDisabled || isGhost
              ? undefined
              : pressed
                ? "1px 1px 0px #000000"
                : size === "sm"
                  ? "2px 2px 0px #000000"
                  : "3px 3px 0px #000000",
          transform:
            !isDisabled && !isGhost && pressed
              ? [{ translateX: 1.5 }, { translateY: 1.5 }]
              : [{ translateX: 0 }, { translateY: 0 }],
        },
        style,
      ]}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={isDisabled ? colors.disabledText : VARIANT_TEXT[variant]}
        />
      ) : (
        <Text
          style={[
            styles.label,
            size === "sm" && styles.labelSm,
            { color: isDisabled ? colors.disabledText : VARIANT_TEXT[variant] },
          ]}
        >
          {label}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radii.control,
    paddingHorizontal: 16,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  label: {
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 16,
    letterSpacing: -0.2,
  },
  labelSm: {
    fontSize: 14,
  },
});
