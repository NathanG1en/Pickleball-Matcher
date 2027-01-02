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

import { borders, colors, radii, spacing, tints, touchTargets } from "@relly/design-tokens";
import { AlertBanner } from "./alert-banner";
import { Button, type ButtonVariant } from "./button";
import { PressBox } from "./press-box";
import { RellyText } from "./relly-text";

/** The round × button in the corner of a dialog. */
export function DialogCloseButton({ onPress }: { readonly onPress: () => void }) {
  return (
    <PressBox onPress={onPress} accessibilityLabel="Close dialog" hitSlop={6} style={styles.close}>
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
    <Modal visible={visible} transparent statusBarTranslucent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={close} accessibilityLabel="Dismiss dialog" />
        <View style={[styles.card, style]} accessibilityViewIsModal>
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export interface DialogProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly description?: string;
  readonly showClose?: boolean;
  readonly showCloseButton?: boolean;
  readonly dismissable?: boolean;
  readonly children?: ReactNode;
}

/** Centered dialog matching web's `Modal`: cream surface, heavy border, display title and scrolling body. */
export function Dialog({
  visible,
  onClose,
  title,
  description,
  showClose,
  showCloseButton,
  dismissable = true,
  children,
}: DialogProps) {
  const renderClose = showClose ?? showCloseButton ?? true;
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
          {renderClose ? <DialogCloseButton onPress={onClose} /> : null}
        </View>
        {children}
      </ScrollView>
    </DialogFrame>
  );
}

export interface ConfirmDialogProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => void;
  readonly title: string;
  readonly message?: string;
  readonly description?: string;
  readonly confirmLabel: string;
  readonly cancelLabel?: string;
  readonly confirmVariant?: ButtonVariant;
  readonly variant?: ButtonVariant;
  readonly stackedActions?: boolean;
  readonly busy?: boolean;
  readonly pending?: boolean;
  readonly confirmDisabled?: boolean;
  readonly error?: string | null;
  readonly children?: ReactNode;
}

/** Asks before something that can't be undone, or that starts something new. */
export function ConfirmDialog({
  visible,
  onClose,
  onConfirm,
  title,
  message,
  description,
  confirmLabel,
  cancelLabel = "Cancel",
  confirmVariant,
  variant,
  stackedActions = false,
  busy = false,
  pending = false,
  confirmDisabled = false,
  error,
  children,
}: ConfirmDialogProps) {
  const body = message ?? description ?? "";
  const buttonVariant = confirmVariant ?? variant ?? "danger";
  const isBusy = busy || pending;
  const close = () => {
    if (!isBusy) onClose();
  };
  return (
    <Dialog visible={visible} onClose={close} title={title} showClose={false} dismissable={!isBusy}>
      {body ? (
        <RellyText variant="bold" style={styles.message}>
          {body}
        </RellyText>
      ) : null}
      {children}
      {error ? <AlertBanner message={error} /> : null}
      <View style={[styles.actions, stackedActions && styles.actionsStacked]}>
        <Button
          label={cancelLabel}
          variant="secondary"
          size="md"
          disabled={isBusy}
          onPress={close}
          style={[styles.action, stackedActions && styles.actionFull]}
        />
        <Button
          label={confirmLabel}
          variant={buttonVariant}
          size="md"
          loading={pending}
          disabled={isBusy || confirmDisabled}
          onPress={onConfirm}
          style={[styles.action, stackedActions && styles.actionFull]}
        />
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", padding: spacing.lg },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: tints.scrim },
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
  body: { padding: spacing.xl, gap: spacing.lg },
  header: { flexDirection: "row", alignItems: "flex-start", gap: spacing.md },
  flex: { flex: 1, gap: 4 },
  title: { fontSize: 24, lineHeight: 28, color: colors.ink },
  description: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  message: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: spacing.md, paddingTop: 4 },
  actionsStacked: { flexDirection: "column", flexWrap: "nowrap", justifyContent: "flex-start" },
  action: { minHeight: touchTargets.md, paddingHorizontal: 16 },
  actionFull: { width: "100%" },
  close: { width: 36, height: 36, borderRadius: radii.pill },
  closeText: { fontSize: 20, lineHeight: 22, color: colors.ink },
});
