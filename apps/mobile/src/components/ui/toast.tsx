import { useCallback, useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { CheckIcon, CloseIcon } from "./icons";
import { RellyText } from "./relly-text";

interface ToastMessage {
  readonly id: number;
  readonly text: string;
  readonly duration: number;
}

/** One message at a time, dismissed after `duration` milliseconds. */
export function useToast() {
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const nextId = useRef(0);
  const show = useCallback((text: string, duration = 3_000) => {
    nextId.current += 1;
    setToast({ id: nextId.current, text, duration });
    AccessibilityInfo.announceForAccessibility(text);
  }, []);
  const dismiss = useCallback(() => setToast(null), []);
  return { toast, show, dismiss };
}

/** Lime message at the bottom of the screen with a bar showing the time left. Place it after `Screen`. */
export function Toast({ toast, onDismiss }: { readonly toast: ToastMessage | null; readonly onDismiss: () => void }) {
  return toast ? <ToastBox key={toast.id} toast={toast} onDismiss={onDismiss} /> : null;
}

function ToastBox({ toast, onDismiss }: { readonly toast: ToastMessage; readonly onDismiss: () => void }) {
  const insets = useSafeAreaInsets();
  const [progress] = useState(() => new Animated.Value(0));

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: toast.duration,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animation.start(({ finished }) => {
      if (finished) onDismiss();
    });
    return () => animation.stop();
  }, [progress, toast.duration, onDismiss]);

  return (
    <View style={[styles.box, { bottom: insets.bottom + spacing.lg }]}>
      <CheckIcon size={16} strokeWidth={3} />
      <RellyText variant="extrabold" style={styles.text}>{toast.text}</RellyText>
      <Pressable accessibilityRole="button" accessibilityLabel="Dismiss" hitSlop={12} onPress={onDismiss}>
        <CloseIcon size={14} strokeWidth={2.5} />
      </Pressable>
      <View style={styles.track}>
        <Animated.View
          style={[styles.bar, { width: progress.interpolate({ inputRange: [0, 1], outputRange: ["0%", "100%"] }) }]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: "absolute",
    left: spacing.lg,
    right: spacing.lg,
    zIndex: 60,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: 48,
    paddingHorizontal: 12,
    paddingBottom: 4,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    overflow: "hidden",
  },
  text: { flex: 1, fontSize: 14, lineHeight: 19, color: colors.ink },
  track: { position: "absolute", left: 0, right: 0, bottom: 0, height: 6, backgroundColor: "rgba(0, 0, 0, 0.2)" },
  bar: { height: "100%", backgroundColor: colors.ink },
});
