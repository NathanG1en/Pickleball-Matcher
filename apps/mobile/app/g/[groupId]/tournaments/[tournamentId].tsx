import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { colors } from "@relly/design-tokens";
import { BracketTournament } from "@/components/tournaments/bracket-tournament";
import { TeamTournament } from "@/components/tournaments/team-tournament";
import { AlertBanner, BackButton, Button, Screen } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";

/** One tournament, as `/g/[groupId]/tournaments/[tournamentId]` on web. */
export default function TournamentDetailScreen() {
  const { groupId, tournamentId } = useLocalSearchParams<{ groupId: string; tournamentId: string }>();
  const { api } = useAuth();
  const query = useQuery({
    queryKey: ["tournament", groupId, tournamentId],
    queryFn: () => api.tournaments.get(groupId, tournamentId),
    enabled: Boolean(groupId && tournamentId),
  });

  if (!query.data) {
    return (
      <Screen>
        <BackButton label="Group" />
        {query.error ? (
          <>
            <AlertBanner
              message={query.error instanceof ApiClientError ? query.error.message : "Could not load this tournament."}
            />
            <Button label="Try Again" variant="secondary" onPress={() => void query.refetch()} />
          </>
        ) : (
          <View style={styles.loading}>
            <ActivityIndicator size="large" color={colors.ink} />
          </View>
        )}
      </Screen>
    );
  }

  const { tournament, players, permissions } = query.data;
  return tournament.format === "team_dual" ? (
    <TeamTournament tournament={tournament} players={players} canOrganize={permissions.canOrganize} />
  ) : (
    <BracketTournament tournament={tournament} canOrganize={permissions.canOrganize} />
  );
}

const styles = StyleSheet.create({
  loading: { paddingVertical: 80, alignItems: "center" },
});
