import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { borders, colors, radii } from "@relly/design-tokens";
import { BottomSheet, Button, RellyText, TextField } from "@/components/ui";

export function ConfirmGroupNameSheet({
  visible,
  onClose,
  onConfirm,
  title,
  description,
  groupName,
  confirmLabel,
  pendingLabel,
  isPending,
  error,
  onClearError,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly onConfirm: (confirmationName: string) => void;
  readonly title: string;
  readonly description: string;
  readonly groupName: string;
  readonly confirmLabel: string;
  readonly pendingLabel: string;
  readonly isPending: boolean;
  readonly error: string | null;
  readonly onClearError?: () => void;
}) {
  const [typed, setTyped] = useState("");
  const matches = typed.trim() === groupName.trim();

  function handleClose() {
    if (isPending) return;
    setTyped("");
    onClearError?.();
    onClose();
  }

  return (
    <BottomSheet
      visible={visible}
      onClose={handleClose}
      title={title.toUpperCase()}
      footer={
        <View style={styles.footerRow}>
          <View style={styles.flex}>
            <Button
              label="Cancel"
              variant="secondary"
              disabled={isPending}
              onPress={handleClose}
            />
          </View>
          <View style={styles.flex}>
            <Button
              label={isPending ? pendingLabel : confirmLabel}
              variant="danger"
              loading={isPending}
              disabled={!matches || isPending}
              onPress={() => onConfirm(typed.trim())}
            />
          </View>
        </View>
      }
    >
      <RellyText variant="body" style={styles.desc}>
        {description}
      </RellyText>

      <View style={styles.targetBox}>
        <RellyText variant="bold" style={styles.targetLabel}>
          TYPE GROUP NAME TO CONFIRM
        </RellyText>
        <RellyText variant="extrabold" style={styles.targetName}>
          {groupName}
        </RellyText>
      </View>

      <TextField
        label="Group name"
        value={typed}
        onChangeText={(val) => {
          setTyped(val);
          if (error) onClearError?.();
        }}
        placeholder={groupName}
        autoCapitalize="none"
        autoCorrect={false}
      />

      {error ? (
        <View style={styles.errorBox}>
          <RellyText variant="bold" style={styles.errorText}>
            {error}
          </RellyText>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footerRow: { flexDirection: "row", gap: 10 },
  desc: { fontSize: 13, lineHeight: 19, color: colors.mutedStrong },
  targetBox: {
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 12,
    gap: 2,
  },
  targetLabel: { fontSize: 10, letterSpacing: 0.5, color: colors.mutedStrong },
  targetName: { fontSize: 15, color: colors.ink },
  errorBox: {
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.dangerText,
    backgroundColor: colors.white,
    padding: 10,
  },
  errorText: { fontSize: 12, color: colors.dangerText },
});
