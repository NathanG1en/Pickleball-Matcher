import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { borders, colors, radii, spacing } from "@relly/design-tokens";
import {
  AlertBox,
  ArrowRightIcon,
  Button,
  Card,
  OtpInput,
  RellyMascot,
  RellyText,
  Screen,
  TextField,
  TextLink,
} from "@/components/ui";
import { useRecoveryEmail } from "@/hooks/use-recovery-email";
import { useAuth } from "@/lib/auth-context";
import { isCompleteOtp } from "@/lib/recovery-email";

/** Mirrors `apps/web/src/app/verify-email/page.tsx`. A 6-digit `?token=` fills the boxes. */
export default function VerifyEmailScreen() {
  const router = useRouter();
  const { account } = useAuth();
  const { token, email: sentTo } = useLocalSearchParams<{ token?: string; email?: string }>();
  const recovery = useRecoveryEmail();
  const [code, setCode] = useState(token && isCompleteOtp(token.trim()) ? token.trim() : "");
  const [emailInput, setEmailInput] = useState("");
  const [shakeSignal, setShakeSignal] = useState(0);
  const [verified, setVerified] = useState<string | null>(null);
  const email = sentTo ?? emailInput.trim();
  const checking = recovery.pending === "verify";

  async function verify(entered: string) {
    if (!email && !account) return;
    if (await recovery.verifyCode(entered, email || undefined)) setVerified(email || account?.email || "Your email");
    else setShakeSignal((count) => count + 1);
  }

  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace(account ? "/(tabs)" : "/(auth)/welcome");
  }

  return (
    <Screen fill>
      <Card style={styles.card}>
        <Pressable onPress={leave} hitSlop={6} accessibilityRole="button" accessibilityLabel="Close" style={styles.close}>
          <RellyText variant="extrabold" style={styles.closeText}>
            ×
          </RellyText>
        </Pressable>

        {verified ? (
          <>
            <View style={styles.mascot}>
              <RellyMascot pose="celebrate" size="lg" />
            </View>
            <View accessibilityLiveRegion="polite" style={styles.heading}>
              <RellyText variant="display" accessibilityRole="header" style={styles.title}>
                EMAIL VERIFIED!
              </RellyText>
              <RellyText variant="bold" style={styles.copy}>
                <RellyText variant="extrabold" style={styles.email}>
                  {verified}
                </RellyText>{" "}
                can now get you back into your account.
              </RellyText>
            </View>
            <Button
              label={account ? "Go to Profile" : "Sign In"}
              rightIcon={<ArrowRightIcon size={16} color={colors.ink} />}
              style={styles.doneButton}
              onPress={() => router.replace(account ? "/(tabs)/profile" : "/(auth)/login")}
            />
          </>
        ) : (
          <>
            <View style={styles.heading}>
              <RellyText variant="display" accessibilityRole="header" style={styles.title}>
                VERIFY EMAIL
              </RellyText>
              <RellyText variant="bold" style={styles.copy}>
                {sentTo ? "We sent a 6-digit code to" : "Enter the 6-digit code from your verification email."}
              </RellyText>
              {sentTo ? (
                <RellyText variant="extrabold" style={styles.email}>
                  {sentTo}
                </RellyText>
              ) : null}
            </View>

            {recovery.error ? <AlertBox>{recovery.error}</AlertBox> : null}

            <OtpInput
              value={code}
              onChange={(next) => {
                setCode(next);
                recovery.clearError();
              }}
              onComplete={(entered) => void verify(entered)}
              autoFocus
              disabled={checking}
              shakeSignal={shakeSignal}
            />

            {sentTo ? null : (
              <TextField
                label="Email Address"
                value={emailInput}
                onChangeText={setEmailInput}
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                keyboardType="email-address"
                placeholder="you@example.com"
              />
            )}

            <Button
              label={checking ? "Checking…" : "Verify Code"}
              loading={checking}
              disabled={!isCompleteOtp(code) || (!email && !account)}
              onPress={() => void verify(code)}
            />

            {account ? (
              <View accessibilityLiveRegion="polite" style={styles.resend}>
                {recovery.resent ? (
                  <RellyText variant="bold" style={styles.copy}>
                    Fresh code on its way. Check your inbox.
                  </RellyText>
                ) : (
                  <>
                    <RellyText variant="bold" style={styles.copy}>
                      Didn&apos;t get it?{" "}
                    </RellyText>
                    <TextLink
                      label={recovery.pending === "resend" ? "Sending…" : "Send a new code"}
                      disabled={recovery.pending !== null}
                      onPress={async () => {
                        if (await recovery.resendCode()) setCode("");
                      }}
                    />
                  </>
                )}
              </View>
            ) : null}
          </>
        )}
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { marginVertical: "auto", gap: 20, padding: spacing.xl, borderRadius: radii.sheet, borderWidth: borders.heavy },
  close: {
    position: "absolute",
    top: 16,
    right: 16,
    zIndex: 1,
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
  },
  closeText: { fontSize: 20, lineHeight: 24, color: colors.ink },
  heading: { gap: 2 },
  title: { marginBottom: 6, fontSize: 24, lineHeight: 30, color: colors.ink, textAlign: "center" },
  copy: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong, textAlign: "center" },
  email: { fontSize: 14, lineHeight: 20, color: colors.ink, textAlign: "center" },
  mascot: { alignItems: "center" },
  doneButton: { alignSelf: "center" },
  resend: { minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center" },
});
