import * as AppleAuthentication from "expo-apple-authentication";
import { Link } from "expo-router";
import { useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { Button, RellyMascot, RellyText, Screen, TextField } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

/**
 * Mirrors `apps/web/src/components/players/auth-split-layout.tsx` + `player-login-form.tsx`:
 * form sits directly on the dot-grid canvas with uppercase Barlow Condensed display title,
 * white bordered inputs, password visibility toggle, lime primary CTA, and `or` divider.
 */
export default function LoginScreen() {
  const { api, apiBaseUrl, setSession } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleLogin() {
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.auth.login({ identifier: identifier.trim(), password });
      await setSession(res.token, res.account);
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        const detail = err instanceof Error ? err.message : "Network error";
        setError(`Could not reach server (${apiBaseUrl}): ${detail}`);
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleAppleSignIn() {
    setError(null);
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });
      if (!credential.identityToken) {
        setError("Apple did not return an identity token.");
        return;
      }
      const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
        .filter(Boolean)
        .join(" ");
      const res = await api.auth.oauthApple({
        idToken: credential.identityToken,
        fullName: fullName || null,
      });
      if (res.status === "signed_in") {
        await setSession(res.token, res.account);
      } else {
        setError("Complete your profile in Create Account to finish Apple Sign-In.");
      }
    } catch (err) {
      if ((err as { code?: string })?.code === "ERR_REQUEST_CANCELED") return;
      setError(err instanceof ApiClientError ? err.message : "Apple Sign-In failed.");
    }
  }

  return (
    <Screen>
      <View style={styles.hero}>
        <RellyMascot pose="wave" size="sm" />
        <RellyText variant="display" style={styles.title}>
          PLAYER SIGN IN
        </RellyText>
      </View>

      {error ? (
        <View style={styles.alert}>
          <RellyText variant="bold" style={styles.alertText}>
            {error}
          </RellyText>
        </View>
      ) : null}

      <View style={styles.form}>
        <TextField
          label="Username or Email"
          value={identifier}
          onChangeText={setIdentifier}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="e.g. rally_champ or you@example.com"
        />

        <View style={styles.passwordWrap}>
          <TextField
            label="Password"
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!passwordVisible}
            placeholder="Enter password"
            style={styles.passwordInput}
          />
          <Pressable
            onPress={() => setPasswordVisible((v) => !v)}
            style={styles.toggleBtn}
            accessibilityRole="button"
          >
            <RellyText variant="bold" style={styles.toggleText}>
              {passwordVisible ? "Hide" : "Show"}
            </RellyText>
          </Pressable>
        </View>

        <Button
          label={submitting ? "Signing in…" : "Sign In"}
          size="lg"
          onPress={handleLogin}
          loading={submitting}
          disabled={!identifier.trim() || !password}
        />
      </View>

      {Platform.OS === "ios" ? (
        <>
          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <RellyText variant="bold" style={styles.dividerText}>
              or
            </RellyText>
            <View style={styles.dividerLine} />
          </View>

          <Button
            label="Continue with Apple"
            variant="dark"
            size="lg"
            onPress={handleAppleSignIn}
          />
        </>
      ) : null}

      <View style={styles.footer}>
        <RellyText variant="bold" style={styles.footerText}>
          New player?{" "}
        </RellyText>
        <Link href="/(auth)/signup" asChild>
          <Pressable accessibilityRole="link">
            <RellyText variant="extrabold" style={styles.footerLink}>
              Create account
            </RellyText>
          </Pressable>
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: {
    marginTop: spacing.xl,
    alignItems: "center",
    gap: spacing.sm,
  },
  title: {
    fontSize: 40,
    lineHeight: 42,
    color: colors.ink,
    textAlign: "center",
  },
  alert: {
    backgroundColor: colors.danger,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    padding: spacing.md,
  },
  alertText: {
    fontSize: 14,
    color: colors.ink,
    textAlign: "center",
  },
  form: {
    gap: spacing.md,
  },
  passwordWrap: {
    position: "relative",
  },
  passwordInput: {
    paddingRight: 64,
  },
  toggleBtn: {
    position: "absolute",
    right: 12,
    bottom: 10,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  toggleText: {
    fontSize: 13,
    color: colors.mutedStrong,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 2,
    backgroundColor: "rgba(0,0,0,0.14)",
  },
  dividerText: {
    fontSize: 12,
    color: colors.mutedStrong,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginTop: spacing.xs,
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
