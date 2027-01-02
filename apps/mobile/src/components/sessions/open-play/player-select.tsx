import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";
import { ChevronDownIcon, Popover, RellyText, SearchField, ShadowPressable } from "@/components/ui";
import { usePopover } from "@/components/ui/popover";

export interface PlayerSelectOption {
  readonly id: string;
  readonly name: string;
  /** In another slot of this game; choosing them here moves them. */
  readonly selectedElsewhere: boolean;
}

/** A player slot: a dropdown with a filter, matching web's `FilterablePlayerSelect`. */
export function PlayerSelect({
  label,
  placeholder,
  value,
  options,
  onChange,
}: {
  readonly label: string;
  readonly placeholder: string;
  readonly value: string;
  readonly options: readonly PlayerSelectOption[];
  readonly onChange: (playerId: string) => void;
}) {
  const { bindAnchor, anchor, open, close: closePopover } = usePopover();
  const [query, setQuery] = useState("");
  const selected = options.find((option) => option.id === value);
  const search = query.trim().toLowerCase();
  const matches = search ? options.filter((option) => option.name.toLowerCase().includes(search)) : options;

  function close() {
    closePopover();
    setQuery("");
  }

  function choose(playerId: string) {
    onChange(playerId);
    close();
  }

  return (
    <View ref={bindAnchor} collapsable={false}>
      <ShadowPressable
        accessibilityRole="combobox"
        accessibilityLabel={label}
        accessibilityValue={{ text: selected?.name ?? placeholder }}
        accessibilityState={{ expanded: anchor !== null }}
        onPress={open}
        style={styles.trigger}
      >
        <RellyText
          variant={selected ? "extrabold" : "body"}
          numberOfLines={1}
          style={[styles.triggerText, !selected && styles.placeholder]}
        >
          {selected?.name ?? placeholder}
        </RellyText>
        <View style={{ transform: [{ rotate: anchor ? "180deg" : "0deg" }] }}>
          <ChevronDownIcon size={16} color={colors.mutedStrong} />
        </View>
      </ShadowPressable>
      <Popover anchor={anchor} onClose={close} label={`${label} options`}>
        <View style={styles.menu}>
          <SearchField
            size="sm"
            accessibilityLabel={`Filter ${label} options`}
            placeholder="Filter players..."
            clearLabel="Clear filter"
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => matches[0] && choose(matches[0].id)}
          />
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled">
            {value ? (
              <Pressable accessibilityRole="button" onPress={() => choose("")} style={styles.option}>
                <RellyText style={styles.clear}>Clear selection</RellyText>
              </Pressable>
            ) : null}
            {matches.length === 0 ? (
              <RellyText style={styles.none}>{`No players found matching "${query}"`}</RellyText>
            ) : null}
            {matches.map((option) => {
              const isSelected = option.id === value;
              return (
                <Pressable
                  key={option.id}
                  role="option"
                  aria-selected={isSelected}
                  onPress={() => choose(option.id)}
                  style={[styles.option, isSelected && styles.optionSelected]}
                >
                  <RellyText variant={isSelected ? "extrabold" : "body"} numberOfLines={1} style={styles.optionText}>
                    {option.name}
                  </RellyText>
                  <RellyText style={styles.optionNote}>
                    {option.selectedElsewhere ? "(Selected)" : isSelected ? "✓" : ""}
                  </RellyText>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </Popover>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  triggerText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.ink },
  placeholder: { color: colors.mutedStrong },
  menu: { gap: 8 },
  list: { maxHeight: 200, flexGrow: 0 },
  listContent: { gap: 4 },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "transparent",
  },
  optionSelected: { borderColor: colors.ink, backgroundColor: colors.accent },
  optionText: { flexShrink: 1, fontSize: 13, color: colors.ink },
  optionNote: { fontSize: 12, color: colors.ink },
  clear: { fontSize: 12, color: colors.mutedStrong },
  none: { paddingVertical: 12, textAlign: "center", fontSize: 12, color: colors.mutedStrong },
});
