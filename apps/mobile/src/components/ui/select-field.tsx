import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";
import { hardShadow } from "@/lib/hard-shadow";
import { AnchoredPopover, usePopover } from "./anchored-popover";
import { CheckIcon, ChevronDownIcon } from "./icons";
import { RellyText } from "./relly-text";

export interface SelectOption {
  readonly value: string;
  readonly label: string;
}

export interface SelectFieldProps {
  readonly accessibilityLabel: string;
  readonly options: readonly SelectOption[];
  readonly value: string;
  readonly onChange: (value: string) => void;
}

/** Full-width dropdown matching `CustomDropdown` (`sizeVariant="sm"`) on web. */
export function SelectField({ accessibilityLabel, options, value, onChange }: SelectFieldProps) {
  const { triggerRef, anchor, open, close } = usePopover();
  const current = options.find((option) => option.value === value) ?? options[0];

  return (
    <>
      <Pressable
        ref={triggerRef}
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${accessibilityLabel}: ${current?.label ?? ""}`}
        accessibilityState={{ expanded: anchor !== null }}
      >
        <View style={styles.trigger}>
          <RellyText variant="bold" style={styles.label} numberOfLines={1}>
            {current?.label}
          </RellyText>
          <ChevronDownIcon size={14} color={colors.ink} strokeWidth={2.5} />
        </View>
      </Pressable>
      <AnchoredPopover anchor={anchor} onClose={close} estimatedHeight={Math.min(240, options.length * 40 + 8)}>
        <ScrollView style={styles.list} contentContainerStyle={styles.listContent}>
          {options.map((option) => {
            const selected = option.value === value;
            return (
              <Pressable
                key={option.value}
                accessibilityRole="menuitem"
                accessibilityState={{ selected }}
                onPress={() => {
                  onChange(option.value);
                  close();
                }}
              >
                <View style={[styles.option, selected && styles.optionSelected]}>
                  <RellyText variant={selected ? "extrabold" : "bold"} style={styles.label} numberOfLines={1}>
                    {option.label}
                  </RellyText>
                  {selected ? <CheckIcon size={14} /> : null}
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      </AnchoredPopover>
    </>
  );
}

const styles = StyleSheet.create({
  trigger: {
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    boxShadow: hardShadow(2),
  },
  label: { flex: 1, fontSize: 12, color: colors.ink },
  list: { maxHeight: 240 },
  listContent: { padding: 4 },
  option: {
    minHeight: 40,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 10,
    borderRadius: 8,
  },
  optionSelected: { backgroundColor: colors.accent },
});
