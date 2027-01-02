import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";
import { hardShadow } from "@/lib/hard-shadow";
import { CloseIcon, SearchIcon } from "./icons";
import { RellyText } from "./relly-text";

export interface SearchFieldProps extends Omit<TextInputProps, "style" | "value" | "onChangeText"> {
  readonly value: string;
  readonly onChangeText: (value: string) => void;
  /** `sm` is the filter inside a menu, without the leading icon. */
  readonly size?: "sm" | "md";
  readonly loading?: boolean;
  readonly clearLabel?: string;
}

/** Search input matching web's `SearchBar`, with a clear button and a "Searching…" note. */
export function SearchField({
  value,
  onChangeText,
  size = "md",
  loading = false,
  clearLabel = "Clear search",
  ...rest
}: SearchFieldProps) {
  return (
    <View style={[styles.box, size === "sm" && styles.boxSm]}>
      {size === "md" ? <SearchIcon size={16} color={colors.muted} /> : null}
      <TextInput
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        placeholderTextColor={colors.muted}
        {...rest}
        value={value}
        onChangeText={onChangeText}
        style={styles.input}
      />
      {loading ? (
        <RellyText variant="bold" style={styles.loading}>Searching…</RellyText>
      ) : value ? (
        <Pressable accessibilityRole="button" accessibilityLabel={clearLabel} hitSlop={12} onPress={() => onChangeText("")}>
          <CloseIcon size={16} color={colors.mutedStrong} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 14,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: hardShadow(2),
  },
  boxSm: { minHeight: 40, paddingHorizontal: 12, borderRadius: 8 },
  input: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 6,
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 16,
    color: colors.ink,
  },
  loading: { fontSize: 12, color: colors.mutedStrong },
});
