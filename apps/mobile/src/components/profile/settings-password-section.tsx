import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { colors } from "@relly/design-tokens";
import { Button, Card, PasswordField, RellyText } from "@/components/ui";
import { apiErrorMessage } from "@/lib/api-error-message";
import { useAuth } from "@/lib/auth-context";
import { passwordDraftState, type PasswordDraft } from "@/lib/password-settings";

const EMPTY: PasswordDraft = { current: "", next: "", confirm: "" };

/** Mirrors the PWA's Settings › Account › Change Password, or Set Password for an account without one. */
export function SettingsPasswordSection({ hasPassword }: { readonly hasPassword: boolean }) {
  const { api, setSession } = useAuth();
  const [draft, setDraft] = useState(EMPTY);
  const [leftNext, setLeftNext] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<{ readonly message: string; readonly current: boolean } | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const { nextError, confirmError, canSave } = passwordDraftState(draft, hasPassword);

  const edit = (key: keyof PasswordDraft) => (value: string) => {
    setDraft((typed) => ({ ...typed, [key]: value }));
    setError(null);
    setSaved(null);
  };

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const session = await api.auth.updatePassword({
        ...(hasPassword ? { currentPassword: draft.current } : {}),
        newPassword: draft.next,
        confirmPassword: draft.confirm,
      });
      // The change signs out every device, so this one carries on with the new session.
      await setSession(session.token, session.account);
      setDraft(EMPTY);
      setLeftNext(false);
      setSaved(hasPassword ? "Password updated" : "Password set");
    } catch (err) {
      setError({
        message: apiErrorMessage(err),
        current: err instanceof ApiClientError && err.field === "currentPassword",
      });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card tone="white" style={styles.card}>
      <RellyText variant="extrabold" accessibilityRole="header" style={styles.title}>
        {hasPassword ? "CHANGE PASSWORD" : "SET PASSWORD"}
      </RellyText>
      {hasPassword ? (
        <PasswordField
          label="Current Password"
          toggleLabel="current password"
          placeholder="Enter current password"
          autoComplete="current-password"
          value={draft.current}
          onChangeText={edit("current")}
          error={error?.current ? error.message : null}
        />
      ) : null}
      <PasswordField
        label="New Password"
        toggleLabel="new password"
        placeholder="At least 10 characters"
        autoComplete="new-password"
        value={draft.next}
        onChangeText={edit("next")}
        onBlur={() => setLeftNext(true)}
        error={leftNext ? nextError : null}
      />
      <PasswordField
        label="Confirm New Password"
        toggleLabel="confirm new password"
        placeholder="Re-enter new password"
        autoComplete="new-password"
        value={draft.confirm}
        onChangeText={edit("confirm")}
        error={confirmError}
      />
      {error && !error.current ? (
        <RellyText variant="bold" accessibilityRole="alert" style={styles.error}>
          {error.message}
        </RellyText>
      ) : null}
      <View style={styles.footer}>
        <View accessibilityLiveRegion="polite" style={styles.status}>
          {saved ? (
            <RellyText variant="bold" style={styles.saved}>
              {saved}
            </RellyText>
          ) : null}
        </View>
        <Button
          label={saving ? "Saving…" : hasPassword ? "Update Password" : "Set Password"}
          size="sm"
          loading={saving}
          disabled={!canSave}
          onPress={() => void save()}
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  title: { fontSize: 14, letterSpacing: 0.6, color: colors.ink },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "flex-end", gap: 12 },
  status: { flex: 1 },
  saved: { fontSize: 14, color: colors.ink },
  error: { fontSize: 12, lineHeight: 16, color: colors.dangerText },
});
