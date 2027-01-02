import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import { colors } from "@relly/design-tokens";
import { AuthScreen } from "@/components/auth/auth-screen";
import { AlertBox, Button, OtpInput, PasswordField, RellyText, TextField, TextLink } from "@/components/ui";
import { accountRoutes } from "@/lib/account-routes";
import { apiErrorMessage } from "@/lib/api-error-message";
import { useAuth } from "@/lib/auth-context";
import { resetPasswordProblem } from "@/lib/recovery-email";

/**
 * Mirrors `apps/web/src/app/reset-password/page.tsx`. Opened with `?email=` after asking for a
 * code, or with `?token=` from a reset link, which needs no code.
 */
export default function ResetPasswordScreen() {
  const router = useRouter();
  const { api, account, setSession } = useAuth();
  const { token, email: sentTo } = useLocalSearchParams<{ token?: string; email?: string }>();
  const [code, setCode] = useState("");
  const [email, setEmail] = useState(sentTo ?? "");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function save() {
    const problem = resetPasswordProblem({ token, code, email, password, confirmPassword });
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      const { session } = await api.auth.resetPassword({
        token: token ?? code,
        password,
        ...(email.trim() ? { email: email.trim() } : {}),
      });
      if (session) await setSession(session.token, session.account);
      setDone(true);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  }

  if (done) {
    return (
      <AuthScreen title="Set New Password" backHref="/(auth)/login">
        <AlertBox variant="success">Your password has been reset.</AlertBox>
        <Button
          label={account ? "Go to Profile" : "Sign In"}
          size="lg"
          onPress={() => router.replace(account ? "/(tabs)/profile" : "/(auth)/login")}
        />
      </AuthScreen>
    );
  }

  return (
    <AuthScreen title="Set New Password" backHref="/(auth)/login">
      {error ? <AlertBox>{error}</AlertBox> : null}

      {token ? null : (
        <>
          <View style={styles.codeGroup}>
            <RellyText variant="bold" style={styles.codeHint}>
              {sentTo ? `Enter the 6-digit code sent to ${sentTo}.` : "Enter the 6-digit code from your email."}
            </RellyText>
            <OtpInput value={code} onChange={setCode} disabled={saving} accessibilityLabel="6-digit reset code" />
          </View>
          {sentTo ? null : (
            <TextField
              label="Email Address"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="email"
              keyboardType="email-address"
              placeholder="you@example.com"
            />
          )}
        </>
      )}

      <PasswordField
        label="New Password"
        toggleLabel="new password"
        value={password}
        onChangeText={setPassword}
        autoComplete="new-password"
        helperText="At least 10 characters."
      />
      <PasswordField
        label="Confirm New Password"
        toggleLabel="confirm new password"
        value={confirmPassword}
        onChangeText={setConfirmPassword}
        autoComplete="new-password"
      />

      <Button
        label={saving ? "Resetting Password…" : "Reset Password"}
        size="lg"
        loading={saving}
        disabled={(!token && !code) || !password || !confirmPassword}
        onPress={() => void save()}
      />

      {token ? null : (
        <View style={styles.footer}>
          <RellyText variant="bold" style={styles.footerText}>
            Need a new code?{" "}
          </RellyText>
          <TextLink label="Request one" onPress={() => router.replace(accountRoutes.forgotPassword)} />
        </View>
      )}
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  codeGroup: { gap: 8 },
  codeHint: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong, textAlign: "center" },
  footer: { flexDirection: "row", alignItems: "center", justifyContent: "center", marginTop: -8 },
  footerText: { fontSize: 14, color: colors.mutedStrong },
});
