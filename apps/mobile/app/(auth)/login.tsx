import * as AppleAuthentication from "expo-apple-authentication";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  AppleIcon,
  BackButton,
  Button,
  EyeIcon,
  EyeOffIcon,
  RellyText,
  Screen,
  TextField,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

/**
 * Mirrors `apps/web/src/app/(auth)/players/login/page.tsx` (`01-login.png`):
 * top-left `< Back` pill, vertically centered uppercase `PLAYER SIGN IN`,
 * shadowed `rounded-2xl` inputs with eye toggle, `Forgot password?`,
 * `Sign In`, `— or —`, white bordered OAuth button, and `New player? Create an account`.
 */
export default function LoginScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ devUser?: string; devPass?: string }>();
  const { api, apiBaseUrl, setSession } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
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
      <BackButton
        label="Back"
        onPress={() => {
          if (router.canGoBack()) router.back();
          else router.replace("/(auth)/welcome");
        }}
      />

      <View style={styles.centerWrap}>
        <RellyText variant="display" style={styles.title}>
          PLAYER SIGN IN
        </RellyText>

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

          <View style={styles.passwordGroup}>
            <TextField
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!passwordVisible}
              rightElement={
                <Pressable
                  onPress={() => setPasswordVisible((v) => !v)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={passwordVisible ? "Hide password" : "Show password"}
                >
                  {passwordVisible ? (
                    <EyeOffIcon size={20} color={colors.ink} />
                  ) : (
                    <EyeIcon size={20} color={colors.ink} />
                  )}
                </Pressable>
              }
            />
            <Pressable
              onPress={() =>
                Alert.alert(
                  "Reset Password",
                  "Use Forgot Password on the Relly web app to reset your password via recovery email.",
                )
              }
              style={styles.forgotWrap}
              accessibilityRole="button"
            >
              <RellyText variant="bold" style={styles.forgotText}>
                Forgot password?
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
              variant="secondary"
              size="lg"
              leftIcon={<AppleIcon size={18} color={colors.ink} />}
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
                Create an account
              </RellyText>
            </Pressable>
          </Link>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  centerWrap: {
    flex: 1,
    paddingTop: 56,
    gap: 18,
  },
  title: {
    fontSize: 38,
    lineHeight: 40,
    letterSpacing: -0.5,
    color: colors.ink,
    textAlign: "center",
    marginBottom: 4,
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
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginVertical: 2,
  },
  dividerLine: {
    flex: 1,
    height: 2,
    backgroundColor: "rgba(0,0,0,0.14)",
  },
  dividerText: {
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
