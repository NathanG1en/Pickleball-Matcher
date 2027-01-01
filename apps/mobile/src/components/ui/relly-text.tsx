import { StyleSheet, Text, type TextProps } from "react-native";
import { getFontFamily, type RellyTextVariant } from "@/lib/typography";

export type { RellyTextVariant } from "@/lib/typography";

export interface RellyTextProps extends TextProps {
  readonly variant?: RellyTextVariant;
  readonly className?: string;
}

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
          fontFamily: getFontFamily(variant, flattened?.fontFamily),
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
