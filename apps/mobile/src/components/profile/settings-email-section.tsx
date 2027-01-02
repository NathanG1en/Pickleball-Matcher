import { useState } from "react";
import { StyleSheet, View } from "react-native";

import type { ApiSelfAccount } from "@relly/api-client";
import { borders, colors } from "@relly/design-tokens";
import { Card, OtpInput, RellyText, TextLink } from "@/components/ui";
import { useRecoveryEmail } from "@/hooks/use-recovery-email";
import { recoveryEmailStatus } from "@/lib/recovery-email";
import { RecoveryEmailForm } from "./recovery-email-form";

/** Mirrors the PWA's Settings › Account › Email: its status, its code, and changing it. */
export function SettingsEmailSection({ account }: { readonly account: ApiSelfAccount }) {
  const recovery = useRecoveryEmail();
  const [editing, setEditing] = useState(false);
  const [code, setCode] = useState("");
  const [shakeSignal, setShakeSignal] = useState(0);
  const status = recoveryEmailStatus(account);

  async function verify(entered: string) {
    if (await recovery.verifyCode(entered, account.email ?? undefined)) setCode("");
    else setShakeSignal((count) => count + 1);
  }

  return (
    <Card tone="white" style={styles.card}>
      <View style={styles.header}>
        <RellyText variant="extrabold" accessibilityRole="header" style={styles.title}>
          EMAIL
        </RellyText>
        {editing ? null : <TextLink label={account.email ? "Change" : "Add"} onPress={() => setEditing(true)} />}
      </View>
      <View style={styles.address}>
        <RellyText variant={account.email ? "extrabold" : "bold"} style={account.email ? styles.email : styles.hint}>
          {account.email ?? "No email yet"}
        </RellyText>
        {status === "missing" ? null : (
          <View style={[styles.tag, { backgroundColor: status === "verified" ? colors.accent : colors.warning }]}>
            <RellyText variant="bold" style={styles.tagText}>
              {status === "verified" ? "✓ Verified" : "Not verified"}
            </RellyText>
          </View>
        )}
      </View>
      {status === "missing" && !editing ? (
        <RellyText variant="bold" style={styles.hint}>
          Add an email to recover your password.
        </RellyText>
      ) : null}

      {status === "unverified" && !editing ? (
        <View style={styles.verify}>
          <RellyText variant="bold" style={styles.copy}>
            Enter the 6-digit code we sent.
          </RellyText>
          <OtpInput
            value={code}
            onChange={(next) => {
              setCode(next);
              recovery.clearError();
            }}
            onComplete={(entered) => void verify(entered)}
            disabled={recovery.pending === "verify"}
            shakeSignal={shakeSignal}
            accessibilityLabel="Email verification code"
          />
          {recovery.error ? (
            <RellyText variant="bold" accessibilityRole="alert" style={styles.error}>
              {recovery.error}
            </RellyText>
          ) : null}
          <View accessibilityLiveRegion="polite" style={styles.resend}>
            <RellyText variant="bold" style={styles.hint}>
              {recovery.resent ? "New code sent." : "Didn't get it? "}
            </RellyText>
            {recovery.resent ? null : (
              <TextLink
                label={recovery.pending === "resend" ? "Sending…" : "Resend code"}
                disabled={recovery.pending !== null}
                onPress={async () => {
                  if (await recovery.resendCode()) setCode("");
                }}
              />
            )}
          </View>
        </View>
      ) : null}

      {editing ? (
        <View style={styles.sectionDivider}>
          <RecoveryEmailForm
            label={account.email ? "New email" : "Email"}
            saving={recovery.pending === "save"}
            error={recovery.error}
            onSave={async (next) => {
              if (!(await recovery.changeEmail(next))) return;
              setEditing(false);
              setCode("");
            }}
            onCancel={() => {
              setEditing(false);
              recovery.clearError();
            }}
          />
        </View>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  header: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginVertical: -8 },
  title: { fontSize: 14, letterSpacing: 0.6, color: colors.ink },
  address: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  email: { fontSize: 14, color: colors.ink },
  tag: { borderWidth: borders.default, borderColor: colors.ink, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2 },
  tagText: { fontSize: 12, color: colors.ink },
  hint: { fontSize: 12, color: colors.mutedStrong },
  copy: { fontSize: 14, color: colors.mutedStrong },
  sectionDivider: {
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: borders.default,
    borderStyle: "dashed",
    borderTopColor: colors.divider,
  },
  verify: {
    gap: 12,
    marginTop: 4,
    paddingTop: 12,
    borderTopWidth: borders.default,
    borderStyle: "dashed",
    borderTopColor: colors.divider,
  },
  resend: { flexDirection: "row", alignItems: "center", justifyContent: "center", minHeight: 44 },
  error: { fontSize: 12, lineHeight: 16, color: colors.dangerText, textAlign: "center" },
});
