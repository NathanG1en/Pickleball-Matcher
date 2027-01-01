import { StyleSheet, Text, type TextProps } from "react-native";

export type RellyTextVariant = "body" | "bold" | "extrabold" | "display" | "wordmark" | "mono";

export interface RellyTextProps extends TextProps {
  readonly variant?: RellyTextVariant;
  readonly className?: string;
}

const FONT_FAMILY: Record<RellyTextVariant, string> = {
  body: "PlusJakartaSans_600SemiBold",
  bold: "PlusJakartaSans_700Bold",
  extrabold: "PlusJakartaSans_800ExtraBold",
  display: "BarlowCondensed_800ExtraBold",
  wordmark: "PlusJakartaSans_800ExtraBold",
  mono: "JetBrainsMono_700Bold",
};

/**
 * Shared Relly text primitive enforcing DESIGN.md font families on iOS and Android.
 * Strips `fontWeight` because iOS falls back to San Francisco when `fontWeight` is
 * combined with a weight-specific Google Font face name.
 */
export function RellyText({ variant = "body", style, ...rest }: RellyTextProps) {
  const flattened = style ? StyleSheet.flatten(style) : undefined;
  return (
    <Text
      style={[
        flattened,
        {
          fontFamily: FONT_FAMILY[variant],
          fontWeight: undefined,
          ...(variant === "wordmark" ? { letterSpacing: -1.4 } : null),
          ...(variant === "display" ? { letterSpacing: -0.4 } : null),
          ...(variant === "mono" ? { fontVariant: ["tabular-nums"] } : null),
        },
      ]}
      {...rest}
    />
  );
}
