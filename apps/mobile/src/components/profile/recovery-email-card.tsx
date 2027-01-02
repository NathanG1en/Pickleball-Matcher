import { useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";

import type { ApiSelfAccount } from "@relly/api-client";
import { borders, colors, radii } from "@relly/design-tokens";
import { ArrowRightIcon, Button, Card, MailWarningIcon, RellyText, TextLink } from "@/components/ui";
import { useRecoveryEmail } from "@/hooks/use-recovery-email";
import { accountRoutes } from "@/lib/account-routes";
import { recoveryEmailStatus } from "@/lib/recovery-email";
import { RecoveryEmailForm } from "./recovery-email-form";

/**
 * Mirrors `apps/web/src/components/players/recovery-email-banner.tsx`: add a recovery email, or
 * verify the one on the account. Hidden once it is verified.
 */
export function RecoveryEmailCard({ account }: { readonly account: ApiSelfAccount }) {
  const router = useRouter();
  const recovery = useRecoveryEmail();
  const [editing, setEditing] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const status = recoveryEmailStatus(account);
  const email = account.email;

  if (status === "verified" || (status === "missing" && dismissed)) return null;
  const arrow = <ArrowRightIcon size={16} color={colors.ink} />;

  return (
    <Card style={styles.card}>
      <View style={styles.top}>
        <View style={styles.icon}>
          <MailWarningIcon size={20} />
        </View>
        <View style={styles.text}>
          <RellyText variant="display" accessibilityRole="header" style={styles.title}>
            {email ? "RECOVERY EMAIL NOT VERIFIED" : "NO RECOVERY EMAIL"}
          </RellyText>
          <RellyText variant="bold" style={styles.detail}>
            {email ?? "You don't have a way to recover your account if you forget your password."}
          </RellyText>
        </View>
      </View>

      {editing ? (
        <RecoveryEmailForm
          label={email ? "New recovery email" : "Recovery email"}
          initialEmail={email ?? ""}
          saving={recovery.pending === "save"}
          error={recovery.error}
          onSave={async (next) => {
            if (await recovery.changeEmail(next)) setEditing(false);
          }}
          onCancel={() => {
            setEditing(false);
            recovery.clearError();
          }}
        />
      ) : (
        <View style={styles.actions}>
          {email ? (
            <View accessibilityLiveRegion="polite" style={styles.links}>
              {recovery.resent ? (
                <RellyText variant="bold" style={styles.detail}>
                  New code sent.
                </RellyText>
              ) : (
                <TextLink
                  label={recovery.pending === "resend" ? "Sending…" : "Resend code"}
                  size="sm"
                  disabled={recovery.pending !== null}
                  onPress={() => void recovery.resendCode()}
                />
              )}
              <RellyText variant="bold" style={styles.detail}>
                ·
              </RellyText>
              <TextLink label="Change email" size="sm" onPress={() => setEditing(true)} />
            </View>
          ) : (
            <TextLink label="Not now" onPress={() => setDismissed(true)} />
          )}
          <Button
            label={email ? "Enter code" : "Add email"}
            size="sm"
            rightIcon={arrow}
            style={styles.action}
            onPress={() => (email ? router.push(accountRoutes.verifyEmail(email)) : setEditing(true))}
          />
        </View>
      )}

      {recovery.error && !editing ? (
        <RellyText variant="bold" accessibilityRole="alert" style={styles.error}>
          {recovery.error}
        </RellyText>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 4, padding: 12, backgroundColor: colors.warningSoft },
  top: { flexDirection: "row", alignItems: "center", gap: 12 },
  icon: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.warning,
  },
  text: { flex: 1 },
  title: { fontSize: 16, lineHeight: 20, color: colors.ink },
  detail: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong },
  actions: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  links: { flexShrink: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 6 },
  action: { minHeight: 44, paddingHorizontal: 12 },
  error: { fontSize: 14, color: colors.dangerText },
});
