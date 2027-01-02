import { Pressable, StyleSheet, View } from "react-native";

import { colors, spacing, tones } from "@relly/design-tokens";
import { RellyText } from "./relly-text";

/** A setting with its one-line explanation and an on/off switch, as on the PWA. */
export function ToggleRow({
  title,
  description,
  value,
  onChange,
}: {
  readonly title: string;
  readonly description: string;
  readonly value: boolean;
  readonly onChange: (value: boolean) => void;
}) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={title}
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
    >
      <View style={styles.row}>
        <View style={styles.copy}>
          <RellyText variant="extrabold" style={styles.title}>
            {title}
          </RellyText>
          <RellyText style={styles.description}>{description}</RellyText>
        </View>
        <View style={[styles.track, value && styles.trackOn]}>
          <View style={[styles.thumb, value && styles.thumbOn]} />
        </View>
      </View>
    </Pressable>
  );
}

/** A checkbox with its label, matching the PWA's bordered black checkboxes. */
export function CheckboxRow({
  label,
  checked,
  onChange,
}: {
  readonly label: string;
  readonly checked: boolean;
  readonly onChange: (checked: boolean) => void;
}) {
  return (
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} onPress={() => onChange(!checked)}>
      <View style={styles.checkRow}>
        <View style={[styles.checkBox, checked && styles.checkBoxOn]}>
          {checked ? <RellyText variant="extrabold" style={styles.checkMark}>✓</RellyText> : null}
        </View>
        <RellyText variant="bold" style={styles.checkLabel}>{label}</RellyText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.lg, paddingVertical: 14 },
  copy: { flex: 1, gap: 4 },
  title: { fontSize: 16, lineHeight: 24, color: colors.ink },
  description: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  track: { width: 44, height: 24, marginTop: 2, borderRadius: 12, padding: 2, backgroundColor: tones.neutral300 },
  trackOn: { backgroundColor: colors.ink },
  thumb: { width: 20, height: 20, borderRadius: 10, borderWidth: 1, borderColor: colors.ink, backgroundColor: colors.white },
  thumbOn: { marginLeft: 20 },
  checkRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  checkBox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  checkBoxOn: { backgroundColor: colors.ink },
  checkMark: { fontSize: 12, lineHeight: 14, color: colors.white },
  checkLabel: { flex: 1, fontSize: 12, color: colors.mutedStrong },
});
