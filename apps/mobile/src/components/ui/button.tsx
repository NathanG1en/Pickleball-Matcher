import type { ReactNode } from "react";
import * as Haptics from "expo-haptics";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { borders, colors, radii, touchTargets } from "@relly/design-tokens";
import { hardShadow } from "@/lib/hard-shadow";

export type ButtonVariant = "primary" | "secondary" | "dark" | "danger" | "ghost";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends Omit<PressableProps, "style" | "children"> {
  readonly label: string;
  readonly variant?: ButtonVariant;
  readonly size?: ButtonSize;
  readonly loading?: boolean;
  readonly haptic?: boolean;
  readonly leftIcon?: ReactNode;
  readonly rightIcon?: ReactNode;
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
  leftIcon,
  rightIcon,
  onPress,
  style,
  ...rest
}: ButtonProps) {
  const isDisabled = disabled || loading;
  const isGhost = variant === "ghost";
  const minHeight = size === "lg" ? 54 : touchTargets[size];
  const borderRadius = size === "lg" ? 16 : radii.control;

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
      {...rest}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.base,
            {
              minHeight,
              borderRadius,
              backgroundColor: isDisabled ? colors.disabledBg : VARIANT_BG[variant],
              borderWidth: isGhost ? 0 : borders.default,
              borderColor: isDisabled ? colors.disabledBorder : colors.ink,
              boxShadow:
                isDisabled || isGhost
                  ? undefined
                  : pressed
                    ? hardShadow(1)
                    : size === "sm"
                      ? hardShadow(2)
                      : hardShadow(3),
              transform:
                !isDisabled && !isGhost && pressed
                  ? [{ translateX: 1.5 }, { translateY: 1.5 }]
                  : [{ translateX: 0 }, { translateY: 0 }],
            },
            style,
          ]}
        >
          {loading ? (
            <ActivityIndicator
              size="small"
              color={isDisabled ? colors.disabledText : VARIANT_TEXT[variant]}
            />
          ) : (
            <View style={styles.contentRow}>
              {leftIcon}
              <Text
                style={[
                  styles.label,
                  size === "sm" && styles.labelSm,
                  size === "lg" && styles.labelLg,
                  { color: isDisabled ? colors.disabledText : VARIANT_TEXT[variant] },
                ]}
              >
                {label}
              </Text>
              {rightIcon}
            </View>
          )}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radii.control,
    paddingHorizontal: 18,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  contentRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  label: {
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 16,
    letterSpacing: -0.2,
  },
  labelSm: {
    fontSize: 14,
  },
  labelLg: {
    fontFamily: "PlusJakartaSans_800ExtraBold",
    fontSize: 17,
    letterSpacing: -0.2,
  },
});
