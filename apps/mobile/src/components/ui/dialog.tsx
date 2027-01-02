import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from "react-native";

import { borders, colors, radii, spacing, tints } from "@relly/design-tokens";
import { Button } from "./button";
import { CloseIcon } from "./icons";
import { RellyText } from "./relly-text";
import { ShadowPressable } from "./shadow-pressable";

/** Centered dialog matching web's `Modal`: cream surface, heavy border and a display title. */
export function Dialog({
  visible,
  onClose,
  title,
  description,
  showCloseButton = true,
  children,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly description?: string;
  readonly showCloseButton?: boolean;
  readonly children: ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Dismiss dialog" />
        <View style={styles.box} accessibilityViewIsModal>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.copy}>
              <RellyText variant="display" style={[styles.title, showCloseButton && styles.titleInset]}>
                {title}
              </RellyText>
              {description ? (
                <RellyText variant="bold" style={[styles.description, showCloseButton && styles.titleInset]}>
                  {description}
                </RellyText>
              ) : null}
            </View>
            {children}
          </ScrollView>
          {showCloseButton ? (
            <ShadowPressable
              accessibilityLabel="Close dialog"
              onPress={onClose}
              containerStyle={styles.closeTarget}
              style={styles.close}
            >
              <CloseIcon size={16} strokeWidth={2.5} />
            </ShadowPressable>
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
  readonly cancelLabel?: string;
  readonly variant?: "danger" | "primary";
  readonly stackedActions?: boolean;
  readonly busy?: boolean;
  readonly error?: string | null;
}

/** Asks before something that can't be undone, or that starts something new. */
export function ConfirmDialog({
  visible,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  variant = "danger",
  stackedActions = false,
  busy = false,
  error,
}: ConfirmDialogProps) {
  return (
    <Dialog visible={visible} onClose={busy ? () => undefined : onClose} title={title} showCloseButton={false}>
      <RellyText variant="bold" style={styles.body}>{description}</RellyText>
      {error ? (
        <View style={styles.error}>
          <RellyText accessibilityRole="alert" variant="bold" style={styles.errorText}>{error}</RellyText>
        </View>
      ) : null}
      <View style={[styles.actions, stackedActions && styles.actionsStacked]}>
        <Button
          label={cancelLabel}
          variant="secondary"
          size="md"
          disabled={busy}
          onPress={onClose}
          style={[styles.action, stackedActions && styles.actionFull]}
        />
        <Button
          label={confirmLabel}
          variant={variant}
          size="md"
          disabled={busy}
          onPress={onConfirm}
          style={[styles.action, stackedActions && styles.actionFull]}
        />
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "center", padding: spacing.lg },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: tints.scrim },
  box: {
    width: "100%",
    maxWidth: 400,
    maxHeight: "90%",
    alignSelf: "center",
    borderRadius: 24,
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  content: { padding: spacing.xl, gap: spacing.lg },
  copy: { gap: 4 },
  title: { fontSize: 24, lineHeight: 28, color: colors.ink, textTransform: "uppercase" },
  titleInset: { paddingRight: 44 },
  description: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  closeTarget: { position: "absolute", top: 14, right: 14 },
  close: {
    width: 36,
    height: 36,
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  body: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
  error: {
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: tints.errorBorder,
    backgroundColor: tints.errorBg,
  },
  errorText: { fontSize: 12, lineHeight: 17, color: tints.errorText },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: spacing.md, paddingTop: 4 },
  actionsStacked: { flexDirection: "column", flexWrap: "nowrap", justifyContent: "flex-start" },
  action: { paddingHorizontal: 16 },
  actionFull: { width: "100%" },
});
