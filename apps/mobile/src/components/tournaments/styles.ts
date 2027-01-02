import { StyleSheet } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";

/** Web's Tailwind neutrals and team colors that have no design token. */
export const shades = {
  neutral50: "#FAFAFA",
  neutral100: "#F5F5F5",
  neutral300: "#D4D4D4",
  neutral700: "#404040",
  completed: "#D0FAE5",
  live: "#FEF3C6",
  lime700: "#497D00",
  /** Stored with a new team, as on web. */
  fire: "#ef4444",
  ice: "#3b82f6",
  team1: "#EC003F",
  team1Soft: "#FFF1F2",
  team2: "#0084D1",
  team2Soft: "#F0F9FF",
} as const;

/** Text and boxes the tournament screens share. */
export const shared = StyleSheet.create({
  heavyCard: {
    borderRadius: radii.card,
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  spread: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  flex: { flex: 1 },
  meta: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  fieldLabel: { fontSize: 12, lineHeight: 16, color: colors.ink },
  rule: { borderTopWidth: 2, borderTopColor: shades.neutral100 },
});
