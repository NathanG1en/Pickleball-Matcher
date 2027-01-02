import { useRef, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";
import {
  CalendarIcon,
  CopyIcon,
  ImportIcon,
  LogOutIcon,
  MobileScrollIconButton,
  PencilIcon,
  Popover,
  RellyText,
  ShadowPressable,
  TrashIcon,
} from "@/components/ui";
import { usePopover } from "@/components/ui/popover";

export type SessionOption = "import" | "rename" | "date" | "duplicate" | "end" | "delete";

const ITEMS: Record<SessionOption, { readonly label: string; readonly icon: (color: string) => ReactNode }> = {
  import: { label: "Import Players", icon: (color) => <ImportIcon size={18} color={color} /> },
  rename: { label: "Rename Session", icon: (color) => <PencilIcon size={18} color={color} strokeWidth={2} /> },
  date: { label: "Change Date", icon: (color) => <CalendarIcon size={18} color={color} strokeWidth={2} /> },
  duplicate: { label: "Duplicate Session", icon: (color) => <CopyIcon size={18} color={color} /> },
  end: { label: "End Session", icon: (color) => <LogOutIcon size={18} color={color} /> },
  delete: { label: "Delete Session", icon: (color) => <TrashIcon size={18} color={color} /> },
};

const isDangerous = (option: SessionOption) => option === "end" || option === "delete";

/** The ··· button and its menu. The choice is reported once the menu has closed. */
export function SessionOptionsMenu({
  options,
  compact = false,
  onSelect,
}: {
  readonly options: readonly SessionOption[];
  /** The smaller button in the scroll header. */
  readonly compact?: boolean;
  readonly onSelect: (option: SessionOption) => void;
}) {
  const { bindAnchor, anchor, open, close } = usePopover();
  const picked = useRef<SessionOption | null>(null);
  const firstDangerous = options.find(isDangerous);

  function reportPicked() {
    const option = picked.current;
    picked.current = null;
    if (option) onSelect(option);
  }

  return (
    <View ref={bindAnchor} collapsable={false}>
      {compact ? (
        <MobileScrollIconButton accessibilityLabel="Open session options" onPress={open}>
          <RellyText variant="extrabold" style={styles.dots}>···</RellyText>
        </MobileScrollIconButton>
      ) : (
        <ShadowPressable accessibilityLabel="Session options" onPress={open} style={styles.button}>
          <RellyText variant="extrabold" style={styles.dots}>···</RellyText>
        </ShadowPressable>
      )}
      <Popover
        anchor={anchor}
        onClose={close}
        onClosed={reportPicked}
        width={260}
        align="right"
        label="session actions"
      >
        {options.map((option) => {
          const color = isDangerous(option) ? colors.dangerText : colors.ink;
          return (
            <View key={option}>
              {option === firstDangerous ? <View style={styles.separator} /> : null}
              <Pressable
                accessibilityRole="menuitem"
                onPress={() => {
                  picked.current = option;
                  close();
                }}
              >
                {({ pressed }) => (
                  <View style={[styles.item, pressed && styles.itemPressed]}>
                    {ITEMS[option].icon(color)}
                    <RellyText style={[styles.itemText, { color }]}>{ITEMS[option].label}</RellyText>
                  </View>
                )}
              </Pressable>
            </View>
          );
        })}
      </Popover>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  dots: { fontSize: 18, lineHeight: 22, color: colors.ink },
  separator: { height: 1, marginVertical: 4, backgroundColor: colors.divider },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 48,
    paddingHorizontal: 12,
    borderRadius: radii.control,
  },
  itemPressed: { backgroundColor: colors.menuActive },
  itemText: { fontSize: 15, lineHeight: 20 },
});
