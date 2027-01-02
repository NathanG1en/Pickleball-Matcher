import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { borders, colors, radii, spacing, tones } from "@relly/design-tokens";
import { RellyText } from "@/components/ui/relly-text";
import { hardShadow } from "@/lib/hard-shadow";

export interface BottomSheetProps {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly title: string;
  readonly subtitle?: string;
  readonly headerRight?: ReactNode;
  readonly footer?: ReactNode;
  readonly children: ReactNode;
}

/**
 * Shared Relly mobile BottomSheet matching `apps/web/src/components/ui/bottom-sheet.tsx`
 * and `DESIGN.md`: `#FFFDF7` surface, `2px` black top & side borders, `24px` top radius,
 * drag handle pill, display title + circular close button, scrollable body, and safe-area footer.
 */
export function BottomSheet({
  visible,
  onClose,
  title,
  subtitle,
  headerRight,
  footer,
  children,
}: BottomSheetProps) {
  const insets = useSafeAreaInsets();

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={onClose} accessibilityLabel="Close sheet" />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.sheetWrap}
        >
          <View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(spacing.lg, insets.bottom + 8) },
            ]}
          >
            <View style={styles.handleWrap}>
              <View style={styles.handle} />
            </View>

            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <RellyText variant="display" style={styles.title} numberOfLines={2}>
                  {title}
                </RellyText>
                {subtitle ? (
                  <RellyText variant="body" style={styles.subtitle}>
                    {subtitle}
                  </RellyText>
                ) : null}
              </View>
              <View style={styles.headerRight}>
                {headerRight}
                <Pressable
                  onPress={onClose}
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  hitSlop={8}
                >
                  {({ pressed }) => (
                    <View
                      style={[
                        styles.closeBtn,
                        {
                          boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                          transform: pressed
                            ? [{ translateX: 1 }, { translateY: 1 }]
                            : [{ translateX: 0 }, { translateY: 0 }],
                        },
                      ]}
                    >
                      <RellyText variant="extrabold" style={styles.closeText}>
                        ×
                      </RellyText>
                    </View>
                  )}
                </Pressable>
              </View>
            </View>

            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.scrollContent}
              keyboardShouldPersistTaps="handled"
            >
              {children}
            </ScrollView>

            {footer ? <View style={styles.footer}>{footer}</View> : null}
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
  },
  sheetWrap: {
    maxHeight: "88%",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: borders.default,
    borderLeftWidth: borders.default,
    borderRightWidth: borders.default,
    borderColor: colors.ink,
    maxHeight: "100%",
  },
  handleWrap: {
    alignItems: "center",
    paddingTop: 10,
    paddingBottom: 4,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: tones.neutral300,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 24,
    lineHeight: 26,
    color: colors.ink,
  },
  subtitle: {
    fontSize: 13,
    color: colors.mutedStrong,
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  closeText: {
    fontSize: 20,
    lineHeight: 22,
    color: colors.ink,
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  footer: {
    paddingHorizontal: spacing.lg,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});
