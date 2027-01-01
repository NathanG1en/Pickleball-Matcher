import * as AppleAuthentication from "expo-apple-authentication";
import { Link } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { ApiClientError } from "@relly/api-client";
import { colors, spacing } from "@relly/design-tokens";
import { Button, Card, RellyMascot, RellyText, Screen, TextField } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

export default function LoginScreen() {
  const { api, apiBaseUrl, setSession } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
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
        setError("Complete your profile in Sign Up to finish Apple Sign-In.");
      }
    } catch (err) {
      if ((err as { code?: string })?.code === "ERR_REQUEST_CANCELED") return;
      setError(err instanceof ApiClientError ? err.message : "Apple Sign-In failed.");
    }
  }

  return (
    <Screen>
      <View style={styles.header}>
        <View style={styles.brandRow}>
          <RellyMascot pose="wave" size="sm" />
          <RellyText variant="wordmark" style={styles.wordmark}>
            relly
          </RellyText>
        </View>
        <RellyText variant="body" style={styles.subtitle}>
          Sign in to your courtside groups.
        </RellyText>
      </View>

      <Card style={styles.card}>
        <TextField
          label="Username or email"
          value={identifier}
          onChangeText={setIdentifier}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="player@example.com"
        />
        <TextField
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="••••••••"
        />
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <Button
          label="Sign In"
          onPress={handleLogin}
          loading={submitting}
          disabled={!identifier.trim() || !password}
        />

        {Platform.OS === "ios" ? (
          <Button
            label="Continue with Apple"
            variant="dark"
            onPress={handleAppleSignIn}
          />
        ) : null}
      </Card>

      <View style={styles.footer}>
        <Text style={styles.footerText}>New to Relly?</Text>
        <Link href="/(auth)/signup" asChild>
          <Button label="Create Account" variant="secondary" size="sm" />
        </Link>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.xl,
    gap: spacing.xs,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  wordmark: {
    fontSize: 42,
    color: colors.ink,
  },
  subtitle: {
    fontSize: 16,
    color: colors.mutedStrong,
  },
  card: {
    gap: spacing.md,
  },
  error: {
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: 14,
    color: colors.dangerText,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  footerText: {
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: 15,
    color: colors.mutedStrong,
  },
});
