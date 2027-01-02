import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { borders, colors } from "@relly/design-tokens";

export interface PopoverAnchor {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Opens a popover beside a control: put `ref` on a `View` with `collapsable={false}` around it. */
export function usePopover() {
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<PopoverAnchor | null>(null);
  return {
    ref,
    anchor,
    open: () => ref.current?.measureInWindow((x, y, width, height) => setAnchor({ x, y, width, height })),
    close: () => setAnchor(null),
  };
}

/** A floating list below its anchor, or above when there is more room there. */
export function Popover({
  anchor,
  onClose,
  align = "left",
  width,
  maxHeight = 240,
  label,
  children,
}: {
  readonly anchor: PopoverAnchor | null;
  readonly onClose: () => void;
  readonly align?: "left" | "right";
  /** Defaults to the anchor's own width. */
  readonly width?: number;
  readonly maxHeight?: number;
  readonly label: string;
  readonly children: ReactNode;
}) {
  const screen = useWindowDimensions();
  const insets = useSafeAreaInsets();
  if (!anchor) return null;

  const boxWidth = Math.min(width ?? anchor.width, screen.width - 32);
  const wantedLeft = align === "right" ? anchor.x + anchor.width - boxWidth : anchor.x;
  const left = Math.min(Math.max(16, wantedLeft), screen.width - boxWidth - 16);
  const below = screen.height - insets.bottom - (anchor.y + anchor.height) - 16;
  const above = anchor.y - insets.top - 16;
  const opensUp = below < Math.min(maxHeight, 200) && above > below;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close menu" />
      <View
        accessibilityLabel={label}
        style={[
          styles.box,
          { left, width: boxWidth, maxHeight: Math.min(maxHeight, opensUp ? above : below) },
          opensUp ? { bottom: screen.height - anchor.y + 4 } : { top: anchor.y + anchor.height + 4 },
        ]}
      >
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  box: {
    position: "absolute",
    overflow: "hidden",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  content: { padding: 4 },
});
