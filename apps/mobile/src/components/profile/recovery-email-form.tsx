import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { Button, TextField, TextLink } from "@/components/ui";

/** One email field with Send code and Cancel, used by the profile card and Settings. */
export function RecoveryEmailForm({
  label,
  initialEmail = "",
  saving,
  error,
  onSave,
  onCancel,
}: {
  readonly label: string;
  readonly initialEmail?: string;
  readonly saving: boolean;
  readonly error?: string | null;
  readonly onSave: (email: string) => void;
  readonly onCancel: () => void;
}) {
  const [email, setEmail] = useState(initialEmail);
  return (
    <View style={styles.form}>
      <TextField
        label={label}
        value={email}
        onChangeText={setEmail}
        autoFocus
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="email"
        keyboardType="email-address"
        placeholder="you@example.com"
        error={error}
      />
      <View style={styles.actions}>
        <Button
          label={saving ? "Sending…" : "Send code"}
          size="sm"
          disabled={saving || !email.trim()}
          style={styles.save}
          onPress={() => onSave(email)}
        />
        <TextLink label="Cancel" onPress={onCancel} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 12 },
  actions: { flexDirection: "row", alignItems: "center", gap: 12 },
  save: { minHeight: 44 },
});
