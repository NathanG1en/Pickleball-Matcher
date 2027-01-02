import { useRouter } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, BackHandler, StyleSheet, View } from "react-native";

import { hasQuickScores, QUICK_SESSION_NAME } from "@relly/core/temporary/session";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { QuickPlayersCard } from "@/components/quick-session/players-card";
import { QuickCompletedRounds, QuickRoundCard } from "@/components/quick-session/round-card";
import { QuickSaveCard, SignInButtons } from "@/components/quick-session/save-card";
import { QuickSetupForm } from "@/components/quick-session/setup-form";
import { AlertBanner, BackButton, Button, Card, ConfirmDialog, Dialog, PageHeader, RellyText, Screen } from "@/components/ui";
import { useQuickSession } from "@/hooks/use-quick-session";
import { useAuth } from "@/lib/auth-context";

/**
 * Fair rounds for a pickup game, with no account or connection. Mirrors the PWA's
 * `components/temporary/temporary-group-client.tsx`; both use `@relly/core/temporary/session`.
 */
export default function QuickSessionScreen() {
  const quick = useQuickSession();
  const { account } = useAuth();
  const router = useRouter();
  const [dialog, setDialog] = useState<"leave" | "reshuffle" | "restart" | null>(null);
  const { session, draft, isLoaded } = quick;
  const hasProgress = session !== null || draft.playerNames.trim() !== "";

  const leave = () => {
    setDialog(null);
    router.dismissTo(account ? "/(tabs)" : "/(auth)/welcome");
  };
  const goBack = () => (hasProgress ? setDialog("leave") : leave());

  useEffect(() => {
    if (!hasProgress) return;
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      setDialog("leave");
      return true;
    });
    return () => subscription.remove();
  }, [hasProgress]);

  return (
    <Screen>
      <PageHeader>
        <Card style={styles.header}>
          <BackButton onPress={goBack} />
          <View style={styles.titles}>
            <RellyText variant="display" accessibilityRole="header" style={styles.title}>
              {session?.name || QUICK_SESSION_NAME}
            </RellyText>
            <RellyText variant="bold" style={styles.subtitle}>
              {session
                ? "Stored on this phone only. Save this session into a new or existing group anytime."
                : "Fast pickup round-robin with fair rotations. Works offline, and stays on this phone until saved."}
            </RellyText>
          </View>
        </Card>
      </PageHeader>

      {quick.isStored ? null : (
        <AlertBanner message="This phone couldn't store your last change. Free up some space and keep this screen open." />
      )}

      {!isLoaded ? (
        <ActivityIndicator size="large" color={colors.ink} />
      ) : !session ? (
        <QuickSetupForm draft={draft} onChange={quick.setDraft} onStart={quick.start} />
      ) : (
        <>
          <QuickSaveCard quick={quick} session={session} />
          <QuickPlayersCard session={session} onAdd={quick.addPlayer} />
          {quick.roundError ? <AlertBanner message={quick.roundError} /> : null}
          {session.currentRound ? (
            <QuickRoundCard
              round={session.currentRound}
              players={session.players}
              onScore={quick.setScore}
              onReshuffle={() => {
                if (session.currentRound && hasQuickScores(session.currentRound)) setDialog("reshuffle");
                else quick.reshuffle();
              }}
              onSave={quick.commitRound}
            />
          ) : (
            <Button
              label={session.rounds.length > 0 ? "Generate Next Round" : "Generate First Round"}
              size="lg"
              onPress={quick.propose}
            />
          )}
          <QuickCompletedRounds session={session} />
          <Button label="Start Over" variant="ghost" size="sm" onPress={() => setDialog("restart")} />
        </>
      )}

      <Dialog visible={dialog === "leave"} onClose={() => setDialog(null)} title="Leave quick session?" showClose={false}>
        <RellyText variant="bold" style={styles.dialogCopy}>
          {account
            ? "It stays on this phone. Save it from the session screen to add it to a group."
            : "It stays on this phone. Sign in to save your rounds to a group."}
        </RellyText>
        {account ? null : <SignInButtons onPress={() => setDialog(null)} />}
        <Button label="Keep playing" variant={account ? "primary" : "secondary"} onPress={() => setDialog(null)} />
        <Button label="Leave without saving" variant="ghost" size="sm" onPress={leave} />
      </Dialog>
      <ConfirmDialog
        visible={dialog === "reshuffle"}
        onClose={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null);
          quick.reshuffle();
        }}
        title={`Reshuffle round ${session?.currentRound?.roundNumber ?? ""}?`}
        description="The scores you entered for this round will be cleared."
        confirmLabel="Reshuffle"
      />
      <ConfirmDialog
        visible={dialog === "restart"}
        onClose={() => setDialog(null)}
        onConfirm={() => {
          setDialog(null);
          void quick.clear();
        }}
        title="Start over?"
        description="This deletes the players, rounds and scores of this quick session from your phone."
        cancelLabel="Keep playing"
        confirmLabel="Delete session"
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.lg, padding: spacing.xl, borderWidth: borders.heavy, borderRadius: radii.sheet },
  titles: { gap: 4 },
  title: { fontSize: 30, lineHeight: 36, color: colors.ink },
  subtitle: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  dialogCopy: { fontSize: 14, lineHeight: 21, color: colors.mutedStrong },
});
