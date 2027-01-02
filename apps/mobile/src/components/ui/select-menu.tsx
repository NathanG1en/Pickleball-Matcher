import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

import { colors, spacing, tones } from "@relly/design-tokens";
import { ChevronDownIcon } from "./icons";
import { Popover, usePopover } from "./popover";
import { PressBox } from "./press-box";
import { RellyText } from "./relly-text";

export interface SelectOption {
  readonly value: string;
  readonly label: string;
}

/** The PWA's `CustomDropdown`: a bordered trigger that opens a list of choices. */
export function SelectMenu({
  label,
  options,
  value,
  onChange,
  placeholder = "Select...",
  disabled = false,
  style,
}: {
  /** Names the control for screen readers. */
  readonly label: string;
  readonly options: readonly SelectOption[];
  readonly value: string;
  readonly onChange: (value: string) => void;
  readonly placeholder?: string;
  readonly disabled?: boolean;
  readonly style?: StyleProp<ViewStyle>;
}) {
  const { ref, anchor, open, close } = usePopover();
  const selected = options.find((option) => option.value === value);
  return (
    <View ref={ref} collapsable={false} style={style}>
      <PressBox
        accessibilityLabel={label}
        accessibilityState={{ expanded: anchor !== null }}
        disabled={disabled}
        onPress={open}
        style={styles.trigger}
      >
        <RellyText
          variant="bold"
          numberOfLines={1}
          style={[styles.value, !selected && styles.placeholder]}
        >
          {selected?.label ?? placeholder}
        </RellyText>
        <ChevronDownIcon size={14} color={colors.ink} strokeWidth={2.5} />
      </PressBox>
      <Popover anchor={anchor} onClose={close} label={label}>
        {options.map((option) => (
          <Pressable
            key={option.value}
            accessibilityRole="menuitem"
            accessibilityState={{ selected: option.value === value }}
            onPress={() => {
              close();
              onChange(option.value);
            }}
          >
            <View style={[styles.option, option.value === value && styles.optionSelected]}>
              <RellyText variant="bold" style={styles.optionText}>
                {option.label}
              </RellyText>
            </View>
          </Pressable>
        ))}
      </Popover>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { justifyContent: "space-between", gap: spacing.sm, minHeight: 36, paddingHorizontal: 12, paddingVertical: 6 },
  value: { flex: 1, fontSize: 12, lineHeight: 16, color: colors.ink },
  placeholder: { color: colors.mutedStrong },
  option: { minHeight: 40, justifyContent: "center", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  optionSelected: { backgroundColor: tones.accentTint },
  optionText: { fontSize: 13, lineHeight: 18, color: colors.ink },
});
