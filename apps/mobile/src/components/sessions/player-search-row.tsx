import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { colors, spacing, tones, typography } from "@relly/design-tokens";
import { PlayersIcon, PressBox, RellyText } from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";
import { UserPlusIcon } from "./session-icons";

/** Search the roster, with Add beside it for someone who isn't on it yet. */
export function PlayerSearchRow({
  value,
  onChange,
  placeholder,
  onAdd,
}: {
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder: string;
  readonly onAdd?: () => void;
}) {
  return (
    <View style={styles.row}>
      <View style={styles.field}>
        <PlayersIcon size={16} color={colors.muted} />
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={colors.muted}
          accessibilityLabel={placeholder.replace(/\.+$/, "")}
          autoCorrect={false}
          style={styles.input}
        />
        {value ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={10} onPress={() => onChange("")}>
            <RellyText variant="extrabold" style={styles.clear}>×</RellyText>
          </Pressable>
        ) : null}
      </View>
      {onAdd ? (
        <PressBox accessibilityLabel="Add player or guest" onPress={onAdd} style={styles.add}>
          <UserPlusIcon size={14} />
          <RellyText variant="extrabold" style={styles.addText}>Add</RellyText>
        </PressBox>
      ) : null}
    </View>
  );
}

/** Nobody on the roster matches: look outside it, or start over. */
export function NoPlayerMatch({
  query,
  onSearchOutside,
  onClear,
}: {
  readonly query: string;
  readonly onSearchOutside?: () => void;
  readonly onClear: () => void;
}) {
  return (
    <View style={styles.empty}>
      <RellyText variant="bold" style={styles.emptyText}>No roster players match “{query}”</RellyText>
      {onSearchOutside ? (
        <PressBox onPress={onSearchOutside} style={styles.add}>
          <UserPlusIcon size={14} />
          <RellyText variant="extrabold" style={styles.addText}>Search outside roster</RellyText>
        </PressBox>
      ) : null}
      <Pressable accessibilityRole="button" hitSlop={8} onPress={onClear}>
        <RellyText variant="bold" style={styles.emptyLink}>Clear search</RellyText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  field: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 48,
    paddingHorizontal: 14,
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: 14,
    backgroundColor: colors.white,
    boxShadow: hardShadow(2),
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  clear: { fontSize: 20, lineHeight: 22, color: colors.mutedStrong },
  add: { minHeight: 40, gap: 4, paddingHorizontal: 12 },
  addText: { fontSize: 12, color: colors.ink },
  empty: {
    alignItems: "center",
    gap: 12,
    padding: 24,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: tones.neutral300,
    borderRadius: 12,
  },
  emptyText: { fontSize: 14, color: colors.mutedStrong, textAlign: "center" },
  emptyLink: { fontSize: 14, color: colors.ink, textDecorationLine: "underline" },
});
