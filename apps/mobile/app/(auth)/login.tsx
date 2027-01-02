import { Link, useLocalSearchParams } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { colors } from "@relly/design-tokens";
import { AuthScreen } from "@/components/auth/auth-screen";
import { SocialSignInButtons } from "@/components/auth/social-sign-in-buttons";
import { AlertBox, Button, PasswordField, RellyText, TextField } from "@/components/ui";
import { accountRoutes } from "@/lib/account-routes";
import { apiErrorMessage } from "@/lib/api-error-message";
import { useAuth } from "@/lib/auth-context";

/** Mirrors `apps/web/src/app/player-login/page.tsx`. */
export default function LoginScreen() {
  const params = useLocalSearchParams<{ devUser?: string; devPass?: string }>();
  const { api, setSession } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const devAutoRan = useRef(false);

  useEffect(() => {
    if (!__DEV__ || devAutoRan.current) return;
    if (typeof params.devUser === "string" && typeof params.devPass === "string") {
      devAutoRan.current = true;
      void api.auth
        .login({ identifier: params.devUser, password: params.devPass })
        .then((res) => setSession(res.token, res.account))
        .catch(() => {});
    }
  }, [api.auth, params.devPass, params.devUser, setSession]);

  async function handleLogin() {
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.auth.login({ identifier: identifier.trim(), password });
      await setSession(res.token, res.account);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <AuthScreen title="Player Sign In" backHref="/(auth)/welcome">
      {error ? <AlertBox>{error}</AlertBox> : null}

      <View style={styles.form}>
        <TextField
          label="Username or Email"
          value={identifier}
          onChangeText={setIdentifier}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          placeholder="e.g. rally_champ or you@example.com"
        />

        <View style={styles.passwordGroup}>
          <PasswordField
            label="Password"
            value={password}
            onChangeText={setPassword}
            autoComplete="current-password"
          />
          <Link href={accountRoutes.forgotPassword} asChild>
            <Pressable style={styles.forgotWrap} hitSlop={12} accessibilityRole="link">
              <RellyText variant="bold" style={styles.forgotText}>
                Forgot password?
              </RellyText>
            </Pressable>
          </Link>
        </View>

        <Button
          label={submitting ? "Signing in…" : "Sign In"}
          size="lg"
          onPress={handleLogin}
          loading={submitting}
          disabled={!identifier.trim() || !password}
        />
      </View>

      <SocialSignInButtons divider="above" onError={setError} />

      <View style={styles.footer}>
        <RellyText variant="bold" style={styles.footerText}>
          New player?{" "}
        </RellyText>
        <Link href="/(auth)/signup" asChild>
          <Pressable accessibilityRole="link">
            <RellyText variant="extrabold" style={styles.footerLink}>
              Create an account
            </RellyText>
          </Pressable>
        </Link>
      </View>
    </AuthScreen>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: 16,
  },
  passwordGroup: {
    gap: 8,
  },
  forgotWrap: {
    alignSelf: "flex-end",
  },
  forgotText: {
    fontSize: 13,
    color: colors.mutedStrong,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  footerText: {
    fontSize: 14,
    color: colors.mutedStrong,
  },
  footerLink: {
    fontSize: 14,
    color: colors.ink,
    textDecorationLine: "underline",
  },
});
