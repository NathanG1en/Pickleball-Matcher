import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useIsFocused, useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { colors } from "@relly/design-tokens";
import { RecapBook } from "@/components/recap/recap-book";
import { BackButton, Button, RellyText, Screen } from "@/components/ui";
import { useReducedMotion } from "@/hooks/use-reduced-motion";
import { useAuth } from "@/lib/auth-context";
import { rememberRecapSeen } from "@/lib/recap/invitation";

/** The yearly recap book, matching `apps/web/src/app/recap/page.tsx`. */
export default function RecapScreen() {
  const { api, account } = useAuth();
  const { from } = useLocalSearchParams<{ from?: string }>();
  const focused = useIsFocused();
  const reduced = useReducedMotion();
  const queryClient = useQueryClient();
  const router = useRouter();
  const accountId = account?.id;

  const recapQuery = useQuery({
    queryKey: ["recap", accountId],
    queryFn: () => api.recap.get(),
    enabled: Boolean(accountId) && focused,
  });
  const recap = recapQuery.data?.recap;
  const year = recap?.year;

  useEffect(() => {
    if (!year || !accountId || !focused) return;
    void rememberRecapSeen(accountId, year);
    api.recap
      .markStatus("opened")
      .then(() => queryClient.invalidateQueries({ queryKey: ["groups", "home"] }))
      .catch(() => {});
  }, [accountId, api, focused, queryClient, year]);

  return (
    <Screen>
      {from === "home" ? null : (
        <View style={styles.back}>
          <BackButton label="Profile" onPress={() => router.navigate("/(tabs)/profile")} />
        </View>
      )}
      {recap && reduced !== null && focused ? (
        // Leaving the tab closes the book, so each visit starts at the cover.
        <RecapBook recap={recap} reduced={reduced} />
      ) : recapQuery.isError ? (
        <View style={styles.status}>
          <RellyText variant="bold" style={styles.errorText}>Could not load your recap.</RellyText>
          <Button label="Try again" variant="secondary" onPress={() => void recapQuery.refetch()} />
        </View>
      ) : (
        <View style={styles.status}><ActivityIndicator color={colors.ink} /></View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  back: { marginBottom: 8 },
  status: { minHeight: 300, alignItems: "center", justifyContent: "center", gap: 16 },
  errorText: { fontSize: 15, color: colors.ink },
});
