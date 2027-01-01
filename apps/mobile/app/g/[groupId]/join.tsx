import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet } from "react-native";
import { RellyText as Text } from "@/components/ui/relly-text";

import { ApiClientError } from "@relly/api-client";
import { colors, spacing } from "@relly/design-tokens";
import { BackButton, Button, Card, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

/**
 * Deep-link target for `/g/[groupId]/join` (Universal Links on iOS, App Links on Android).
 */
export default function JoinGroupScreen() {
  const { groupId } = useLocalSearchParams<{ groupId: string }>();
  const router = useRouter();
  const { api } = useAuth();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const joinMutation = useMutation({
    mutationFn: () => api.groups.join(groupId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      router.replace({ pathname: "/g/[groupId]", params: { groupId } });
    },
    onError: (err) => {
      setError(err instanceof ApiClientError ? err.message : "Could not join group.");
    },
  });

  return (
    <Screen>
      <BackButton label="Groups" />
      <Card style={styles.card}>
        <Text style={styles.title}>Join Group</Text>
        <Text style={styles.body}>Join this Relly group to track ratings and play rounds.</Text>
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <Button
          label="Join Group"
          loading={joinMutation.isPending}
          onPress={() => {
            setError(null);
            joinMutation.mutate();
          }}
        />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: spacing.md },
  title: { fontSize: 24, fontFamily: "BarlowCondensed_800ExtraBold", color: colors.ink },
  body: { fontSize: 15, fontFamily: "PlusJakartaSans_600SemiBold", color: colors.mutedStrong },
  error: { fontSize: 14, fontFamily: "PlusJakartaSans_700Bold", color: colors.dangerText },
});
