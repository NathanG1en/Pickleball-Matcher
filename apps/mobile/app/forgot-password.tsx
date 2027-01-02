import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { AuthScreen } from "@/components/auth/auth-screen";
import { AlertBox, Button, RellyText, TextField } from "@/components/ui";
import { accountRoutes } from "@/lib/account-routes";
import { apiErrorMessage } from "@/lib/api-error-message";
import { useAuth } from "@/lib/auth-context";

/** Mirrors `apps/web/src/app/forgot-password/page.tsx`. */
export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { api } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  async function send() {
    setSending(true);
    setError(null);
    try {
      setMessage((await api.auth.forgotPassword({ identifier: identifier.trim() })).message);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSending(false);
    }
  }

  return (
    <AuthScreen title="Forgot Password" backHref="/(auth)/login">
      {message ? (
        <>
          <View accessibilityLiveRegion="polite" style={styles.sent}>
            <RellyText variant="bold" style={styles.sentText}>
              {message}
            </RellyText>
            <RellyText variant="body" style={styles.sentHint}>
              Check your spam folder if it doesn&apos;t arrive soon.
            </RellyText>
          </View>
          <Button
            label="Enter Reset Code"
            size="lg"
            onPress={() => {
              const email = identifier.trim();
              router.push(accountRoutes.resetPassword(email.includes("@") ? email : undefined));
            }}
          />
        </>
      ) : (
        <>
          <RellyText variant="bold" style={styles.intro}>
            We&apos;ll email you a 6-digit reset code.
          </RellyText>
          {error ? <AlertBox>{error}</AlertBox> : null}
          <TextField
            label="Username or Email"
            value={identifier}
            onChangeText={setIdentifier}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            placeholder="e.g. rally_champ or you@example.com"
            helperText="Requires a recovery email on your account."
          />
          <Button
            label={sending ? "Sending Code…" : "Send Reset Code"}
            size="lg"
            loading={sending}
            disabled={!identifier.trim()}
            onPress={() => void send()}
          />
        </>
      )}
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  intro: { marginTop: -10, fontSize: 14, color: colors.mutedStrong, textAlign: "center" },
  sent: {
    gap: 4,
    padding: spacing.lg,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.accentSoft,
  },
  sentText: { fontSize: 14, lineHeight: 20, color: colors.ink, textAlign: "center" },
  sentHint: { fontSize: 12, lineHeight: 16, color: colors.ink, textAlign: "center" },
});
