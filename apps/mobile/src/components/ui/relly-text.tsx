import { Text, type TextProps } from "react-native";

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
 * Shared Relly text primitive enforcing the exact DESIGN.md font families
 * (`Plus Jakarta Sans`, `Barlow Condensed`, `JetBrains Mono`) on both iOS and Android.
 */
export function RellyText({ variant = "body", style, ...rest }: RellyTextProps) {
  return (
    <Text
      style={[
        {
          fontFamily: FONT_FAMILY[variant],
          ...(variant === "wordmark" ? { letterSpacing: -1.4 } : null),
          ...(variant === "display" ? { letterSpacing: -0.4 } : null),
          ...(variant === "mono" ? { fontVariant: ["tabular-nums"] } : null),
        },
        style,
      ]}
      {...rest}
    />
  );
}
