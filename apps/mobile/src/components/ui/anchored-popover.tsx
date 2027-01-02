import { useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

import { borders, colors } from "@relly/design-tokens";

interface Anchor {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Measures the trigger it is attached to, so a popover can open beside it. */
export function usePopover() {
  const triggerRef = useRef<ComponentRef<typeof View>>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const open = () =>
    triggerRef.current?.measureInWindow((x, y, width, height) => setAnchor({ x, y, width, height }));
  return { triggerRef, anchor, open, close: () => setAnchor(null) };
}

export interface AnchoredPopoverProps {
  readonly anchor: Anchor | null;
  readonly onClose: () => void;
  /** Height to leave room for. With less below the trigger, the popover opens above it. */
  readonly estimatedHeight: number;
  /** Fixed width, lined up with the trigger's right edge. Without it, as wide as the trigger. */
  readonly width?: number;
  readonly children: ReactNode;
}

/** A menu floating beside its trigger, like `useOptionsMenu` and `CustomDropdown` on web. */
export function AnchoredPopover({ anchor, onClose, estimatedHeight, width, children }: AnchoredPopoverProps) {
  const screen = useWindowDimensions();
  if (!anchor) return null;

  const below = anchor.y + anchor.height + 6;
  const opensUp = below + estimatedHeight > screen.height && anchor.y > estimatedHeight;
  return (
    <Modal visible transparent statusBarTranslucent animationType="fade" onRequestClose={onClose}>
      <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close menu" />
      <View
        style={[
          styles.menu,
          width ? { width, right: screen.width - anchor.x - anchor.width } : { width: anchor.width, left: anchor.x },
          opensUp ? { bottom: screen.height - anchor.y + 6 } : { top: below },
        ]}
      >
        {children}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: "absolute",
    overflow: "hidden",
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
});
