import * as AppleAuthentication from "expo-apple-authentication";
import { useRouter } from "expo-router";
import { useState } from "react";
import { Platform, StyleSheet, View } from "react-native";

import { colors, spacing } from "@relly/design-tokens";
import { AppleIcon, Button, GoogleIcon, RellyText } from "@/components/ui";
import { accountRoutes } from "@/lib/account-routes";
import { useAuth } from "@/lib/auth-context";
import { googleSignInAvailable, requestGoogleIdToken } from "@/lib/google-sign-in";
import {
  pendingSignupFrom,
  setPendingSocialSignup,
  socialSignInError,
  type SocialProvider,
} from "@/lib/social-sign-in";

const appleAvailable = Platform.OS === "ios";

async function requestAppleIdToken(): Promise<{ idToken: string; fullName: string | null } | null> {
  try {
    const { FULL_NAME, EMAIL } = AppleAuthentication.AppleAuthenticationScope;
    const credential = await AppleAuthentication.signInAsync({ requestedScopes: [FULL_NAME, EMAIL] });
    if (!credential.identityToken) throw new Error("Apple did not return an identity token.");
    const { givenName, familyName } = credential.fullName ?? {};
    return {
      idToken: credential.identityToken,
      fullName: [givenName, familyName].filter(Boolean).join(" ") || null,
    };
  } catch (error) {
    if ((error as { code?: string })?.code === "ERR_REQUEST_CANCELED") return null;
    throw error;
  }
}

/**
 * Continue with Apple (iOS) and Google (when a client id is set), with the "or" line between them
 * and the password form. A returning player is signed in; a first-time one goes to Finish your
 * profile; a refusal, such as an unverified email on an existing account, is shown by `onError`.
 */
export function SocialSignInButtons({
  divider,
  onError,
}: {
  readonly divider: "above" | "below";
  readonly onError: (message: string | null) => void;
}) {
  const router = useRouter();
  const { api, setSession } = useAuth();
  const [pending, setPending] = useState<SocialProvider | null>(null);

  if (!appleAvailable && !googleSignInAvailable) return null;

  async function signIn(provider: SocialProvider) {
    onError(null);
    setPending(provider);
    try {
      const identity =
        provider === "apple"
          ? await requestAppleIdToken()
          : await requestGoogleIdToken().then((idToken) => (idToken ? { idToken, fullName: null } : null));
      if (!identity) return;
      const response = await (provider === "apple" ? api.auth.oauthApple(identity) : api.auth.oauthGoogle(identity));
      if (response.status === "signed_in") {
        await setSession(response.token, response.account);
        return;
      }
      setPendingSocialSignup(pendingSignupFrom(identity.idToken, response));
      router.push(accountRoutes.finishSignup);
    } catch (error) {
      onError(socialSignInError(provider, error));
    } finally {
      setPending(null);
    }
  }

  const line = (
    <View style={styles.dividerRow}>
      <View style={styles.dividerLine} />
      <RellyText variant="bold" style={styles.dividerText}>
        or
      </RellyText>
      <View style={styles.dividerLine} />
    </View>
  );

  return (
    <>
      {divider === "above" ? line : null}
      {appleAvailable ? (
        <Button
          label={pending === "apple" ? "Opening Apple…" : "Continue with Apple"}
          variant="secondary"
          size="lg"
          leftIcon={<AppleIcon size={18} color={colors.ink} />}
          disabled={pending !== null}
          onPress={() => void signIn("apple")}
        />
      ) : null}
      {googleSignInAvailable ? (
        <Button
          label={pending === "google" ? "Opening Google…" : "Continue with Google"}
          variant="secondary"
          size="lg"
          leftIcon={<GoogleIcon size={20} />}
          disabled={pending !== null}
          onPress={() => void signIn("google")}
        />
      ) : null}
      {divider === "below" ? line : null}
    </>
  );
}

const styles = StyleSheet.create({
  dividerRow: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  dividerLine: { flex: 1, height: 2, backgroundColor: colors.ink, opacity: 0.14 },
  dividerText: { fontSize: 13, color: colors.mutedStrong },
});
