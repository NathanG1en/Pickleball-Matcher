import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { borders, colors, radii, touchTargets } from "@relly/design-tokens";
import { hardShadow } from "@/lib/hard-shadow";
import { AlertBanner } from "./alert-banner";
import { Button } from "./button";
import { CloseIcon } from "./icons";
import { RellyText } from "./relly-text";

export interface DialogProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly showCloseButton?: boolean;
  readonly children: ReactNode;
}

/** Centered dialog matching `Modal` on web. Prefer `BottomSheet` where the PWA uses a sheet. */
export function Dialog({ visible, onClose, title, showCloseButton = true, children }: DialogProps) {
  return (
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close dialog backdrop" />
        <View style={styles.panel} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <RellyText
              variant="display"
              accessibilityRole="header"
              style={[styles.title, showCloseButton && styles.titleBesideClose]}
            >
              {title.toUpperCase()}
            </RellyText>
            {children}
          </ScrollView>
          {showCloseButton ? (
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Close dialog"
              hitSlop={6}
              style={styles.closeSlot}
            >
              {({ pressed }) => (
                <View style={[styles.close, { boxShadow: hardShadow(pressed ? 1 : 2) }]}>
                  <CloseIcon size={16} />
                </View>
              )}
            </Pressable>
          ) : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface ConfirmDialogProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
  readonly pending?: boolean;
  readonly error?: string | null;
}

/** Destructive confirmation matching `ConfirmDialog` on web. */
export function ConfirmDialog({
  visible,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  pending = false,
  error,
}: ConfirmDialogProps) {
  const close = () => {
    if (!pending) onClose();
  };
  return (
    <Dialog visible={visible} onClose={close} title={title} showCloseButton={false}>
      <RellyText variant="bold" style={styles.description}>
        {description}
      </RellyText>
      {error ? <AlertBanner message={error} /> : null}
      <View style={styles.actions}>
        <Button label="Cancel" size="sm" variant="secondary" disabled={pending} onPress={close} style={styles.action} />
        <Button label={confirmLabel} size="sm" variant="danger" disabled={pending} onPress={onConfirm} style={styles.action} />
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "center", padding: 16 },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(0, 0, 0, 0.55)",
  },
  panel: {
    width: "100%",
    maxWidth: 448,
    maxHeight: "90%",
    alignSelf: "center",
    borderRadius: 24,
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    overflow: "hidden",
  },
  content: { padding: 24, gap: 16 },
  title: { fontSize: 24, lineHeight: 32, color: colors.ink },
  titleBesideClose: { paddingRight: 48 },
  closeSlot: { position: "absolute", top: 16, right: 16 },
  close: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  description: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: 12, paddingTop: 8 },
  action: { minHeight: touchTargets.md, paddingHorizontal: 16 },
});
