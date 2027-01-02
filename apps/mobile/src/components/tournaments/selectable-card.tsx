import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";
import { CheckIcon, RellyText } from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";
import { shades } from "./styles";

/** A checkbox row that fills with lime when ticked, for divisions and players. */
export function SelectableCard({
  label,
  checked,
  disabled = false,
  onToggle,
  children,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly disabled?: boolean;
  readonly onToggle: () => void;
  readonly children: ReactNode;
}) {
  return (
    <Pressable
      onPress={onToggle}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityLabel={label}
      accessibilityState={{ checked, disabled }}
    >
      <View style={[styles.card, disabled && styles.cardDisabled, checked && styles.cardChecked]}>
        <View style={[styles.box, disabled && styles.boxDisabled, checked && styles.boxChecked]}>
          {checked ? <CheckIcon size={14} color={colors.white} strokeWidth={4} /> : null}
        </View>
        {children}
      </View>
    </Pressable>
  );
}

/** "Select All | Clear" beside a picker's heading. */
export function SelectAllLinks({
  onSelectAll,
  onClear,
  divider = "|",
  accent = colors.ink,
}: {
  readonly onSelectAll: () => void;
  readonly onClear: () => void;
  readonly divider?: string;
  readonly accent?: string;
}) {
  return (
    <View style={styles.links}>
      <Pressable onPress={onSelectAll} accessibilityRole="button" hitSlop={10}>
        <RellyText variant="bold" style={[styles.link, { color: accent }]}>
          Select All
        </RellyText>
      </Pressable>
      <RellyText variant="bold" style={styles.link}>
        {divider}
      </RellyText>
      <Pressable onPress={onClear} accessibilityRole="button" hitSlop={10}>
        <RellyText variant="bold" style={[styles.link, styles.clear]}>
          Clear
        </RellyText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: shades.neutral300,
    backgroundColor: colors.surface,
  },
  cardDisabled: { borderStyle: "dashed", borderColor: colors.disabledBorder, backgroundColor: shades.neutral100 },
  cardChecked: { borderStyle: "solid", borderColor: colors.ink, backgroundColor: colors.accent, boxShadow: hardShadow(3) },
  box: {
    width: 20,
    height: 20,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 4,
    borderWidth: 1,
    borderColor: colors.muted,
    backgroundColor: colors.white,
  },
  boxDisabled: { borderColor: shades.neutral300 },
  boxChecked: { borderColor: colors.ink, backgroundColor: colors.ink },
  links: { flexDirection: "row", alignItems: "center", gap: 10 },
  link: { fontSize: 14, lineHeight: 20, color: colors.ink },
  clear: { color: colors.mutedStrong },
});
