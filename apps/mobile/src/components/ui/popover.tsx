import { useCallback, useEffect, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Keyboard, Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

import { colors, spacing } from "@relly/design-tokens";

export interface PopoverAnchor {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Opens a popover next to the view attached to `bindAnchor`. */
export function usePopover() {
  const anchorNode = useRef<ComponentRef<typeof View> | null>(null);
  const [anchor, setAnchor] = useState<PopoverAnchor | null>(null);
  const bindAnchor = useCallback((node: ComponentRef<typeof View> | null) => {
    anchorNode.current = node;
  }, []);
  const open = useCallback(() => {
    anchorNode.current?.measureInWindow((x: number, y: number, width: number, height: number) =>
      setAnchor({ x, y, width, height }),
    );
  }, []);
  const close = useCallback(() => setAnchor(null), []);
  return { bindAnchor, anchor, open, close };
}

const GAP = 6;

/**
 * Menu box anchored to a control, like web's dropdowns. It opens below its anchor, or above when
 * there is no room, and stays clear of the keyboard. `onClosed` runs once it has gone: iOS can't
 * present a dialog while this one is still being dismissed.
 */
export function Popover({
  anchor,
  onClose,
  onClosed,
  width,
  align = "left",
  label,
  children,
}: {
  readonly anchor: PopoverAnchor | null;
  readonly onClose: () => void;
  readonly onClosed?: () => void;
  /** Defaults to the anchor's width. */
  readonly width?: number;
  readonly align?: "left" | "right";
  readonly label: string;
  readonly children: ReactNode;
}) {
  const screen = useWindowDimensions();
  const [height, setHeight] = useState<number | null>(null);
  const [keyboard, setKeyboard] = useState(0);
  const wasOpen = useRef(false);

  useEffect(() => {
    const shown = Keyboard.addListener("keyboardDidShow", (event) => setKeyboard(event.endCoordinates.height));
    const hidden = Keyboard.addListener("keyboardDidHide", () => setKeyboard(0));
    return () => {
      shown.remove();
      hidden.remove();
    };
  }, []);

  useEffect(() => {
    if (anchor) {
      wasOpen.current = true;
      return;
    }
    if (!wasOpen.current) return;
    wasOpen.current = false;
    if (Platform.OS !== "ios") onClosed?.();
  }, [anchor, onClosed]);

  const boxWidth = width ?? anchor?.width ?? 0;
  const bottom = screen.height - keyboard - spacing.sm;
  const below = anchor ? anchor.y + anchor.height + GAP : 0;
  const above = anchor ? anchor.y - GAP - (height ?? 0) : 0;
  const top = below + (height ?? 0) <= bottom ? below : Math.max(spacing.sm, Math.min(above, bottom - (height ?? 0)));
  const left = anchor ? (align === "right" ? anchor.x + anchor.width - boxWidth : anchor.x) : 0;

  return (
    <Modal
      visible={anchor !== null}
      transparent
      animationType="none"
      statusBarTranslucent
      navigationBarTranslucent
      onRequestClose={onClose}
      onDismiss={Platform.OS === "ios" ? onClosed : undefined}
    >
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel={`Close ${label}`} />
      <View
        onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
        style={[
          styles.box,
          { top, left: Math.max(spacing.sm, left), width: boxWidth, opacity: height === null ? 0 : 1 },
        ]}
      >
        {children}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: StyleSheet.absoluteFill,
  box: {
    position: "absolute",
    borderRadius: 20,
    borderWidth: 2.5,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    padding: 8,
  },
});
