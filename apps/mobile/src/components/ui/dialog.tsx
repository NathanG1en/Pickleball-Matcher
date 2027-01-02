import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

import { borders, colors, radii, spacing, tones } from "@relly/design-tokens";
import { Button, type ButtonVariant } from "./button";
import { PressBox } from "./press-box";
import { RellyText } from "./relly-text";

/** The round × button in the corner of a dialog. */
export function DialogCloseButton({ onPress }: { readonly onPress: () => void }) {
  return (
    <PressBox onPress={onPress} accessibilityLabel="Close" hitSlop={6} style={styles.close}>
      <RellyText variant="extrabold" style={styles.closeText}>
        ×
      </RellyText>
    </PressBox>
  );
}

/** A centered card over a dimmed page. Its children lay themselves out; most callers want `Dialog`. */
export function DialogFrame({
  visible,
  onClose,
  dismissable = true,
  style,
  children,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly dismissable?: boolean;
  readonly style?: StyleProp<ViewStyle>;
  readonly children: ReactNode;
}) {
  const close = () => {
    if (dismissable) onClose();
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Close dialog" />
        <View style={[styles.card, style]}>{children}</View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

/** The PWA's `Modal`: title, one line of help, a close button and a scrolling body. */
export function Dialog({
  visible,
  onClose,
  title,
  description,
  showClose = true,
  dismissable,
  children,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly description?: string;
  readonly showClose?: boolean;
  readonly dismissable?: boolean;
  readonly children?: ReactNode;
}) {
  return (
    <DialogFrame visible={visible} onClose={onClose} dismissable={dismissable}>
      <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
        <View style={styles.header}>
          <View style={styles.flex}>
            <RellyText variant="display" style={styles.title} accessibilityRole="header">
              {title.toUpperCase()}
            </RellyText>
            {description ? (
              <RellyText variant="bold" style={styles.description}>
                {description}
              </RellyText>
            ) : null}
          </View>
          {showClose ? <DialogCloseButton onPress={onClose} /> : null}
        </View>
        {children}
      </ScrollView>
    </DialogFrame>
  );
}

/** Asks before something that can't be taken back. `Alert` does nothing in a browser build. */
export function ConfirmDialog({
  visible,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  cancelLabel = "Cancel",
  confirmVariant = "danger",
  pending = false,
  confirmDisabled = false,
  error,
  children,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly title: string;
  readonly message: string;
  readonly confirmLabel: string;
  readonly cancelLabel?: string;
  readonly confirmVariant?: ButtonVariant;
  readonly pending?: boolean;
  readonly confirmDisabled?: boolean;
  readonly error?: string | null;
  readonly children?: ReactNode;
}) {
  return (
    <Dialog visible={visible} onClose={onClose} title={title} showClose={false} dismissable={!pending}>
      <RellyText variant="bold" style={styles.message}>
        {message}
      </RellyText>
      {children}
      {error ? (
        <RellyText variant="bold" style={styles.error} accessibilityRole="alert">
          {error}
        </RellyText>
      ) : null}
      <View style={styles.actions}>
        <Button label={cancelLabel} variant="secondary" size="sm" disabled={pending} onPress={onClose} />
        <Button
          label={confirmLabel}
          variant={confirmVariant}
          size="sm"
          loading={pending}
          disabled={confirmDisabled}
          onPress={onConfirm}
        />
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg },
  backdrop: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: tones.scrim },
  card: {
    width: "100%",
    maxWidth: 448,
    maxHeight: "90%",
    overflow: "hidden",
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    borderRadius: radii.sheet,
    backgroundColor: colors.surface,
  },
  body: { padding: 24, gap: spacing.lg },
  header: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  flex: { flex: 1, gap: 4 },
  title: { fontSize: 24, lineHeight: 28, color: colors.ink },
  description: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  message: { fontSize: 14, lineHeight: 20, color: tones.neutral700 },
  error: { fontSize: 12, lineHeight: 16, color: tones.red700 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: spacing.md },
  close: { width: 36, height: 36, borderRadius: radii.pill },
  closeText: { fontSize: 20, lineHeight: 22, color: colors.ink },
});
