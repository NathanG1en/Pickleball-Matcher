export type RellyTextVariant = "body" | "bold" | "extrabold" | "display" | "wordmark" | "mono";

const FONT_FAMILY: Record<RellyTextVariant, string> = {
  body: "PlusJakartaSans_600SemiBold",
  bold: "PlusJakartaSans_700Bold",
  extrabold: "PlusJakartaSans_800ExtraBold",
  display: "BarlowCondensed_800ExtraBold",
  wordmark: "PlusJakartaSans_800ExtraBold",
  mono: "JetBrainsMono_700Bold",
};

export function getFontFamily(variant: RellyTextVariant, override?: string): string {
  return override ?? FONT_FAMILY[variant];
}
