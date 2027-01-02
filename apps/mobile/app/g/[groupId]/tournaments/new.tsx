import { Redirect, useLocalSearchParams, useRouter } from "expo-router";
import { ActivityIndicator, StyleSheet, View } from "react-native";

import { ApiClientError } from "@relly/api-client";
import { colors } from "@relly/design-tokens";
import { BracketCreationForm } from "@/components/tournaments/bracket-creation-form";
import { CreateTournamentScreen } from "@/components/tournaments/create-tournament-screen";
import { shades } from "@/components/tournaments/styles";
import { TeamCreationForm } from "@/components/tournaments/team-creation-form";
import { useCreateTournament } from "@/components/tournaments/use-create-tournament";
import { useTournamentRoster } from "@/components/tournaments/use-tournament-roster";
import { AlertBanner, Button, Card, RellyText } from "@/components/ui";

const FORMATS = [
  {
    format: "bracket",
    title: "Division Brackets",
    description: "Single-elimination brackets for Men's, Women's, and Mixed.",
  },
  {
    format: "team_dual",
    title: "Team Tournament",
    description: "Auto-balanced team-vs-team play with locked doubles pairs.",
  },
] as const;

/** Choosing a format, then building the tournament, as `/g/[groupId]/tournaments/new` on web. */
export default function NewTournamentScreen() {
  const { groupId, format } = useLocalSearchParams<{ groupId: string; format?: string }>();
  const router = useRouter();
  const roster = useTournamentRoster(groupId);
  const creation = useCreateTournament(groupId);
  const dashboard = roster.query.data;

  // Only organizers create tournaments; the server refuses anyone else too.
  if (dashboard && !dashboard.permissions.canOrganize) {
    return <Redirect href={{ pathname: "/g/[groupId]", params: { groupId } }} />;
  }

  function chooseFormat(next: string | undefined) {
    creation.setError(null);
    router.setParams({ format: next });
  }

  if (format !== "bracket" && format !== "team_dual") {
    return (
      <CreateTournamentScreen
        key="format"
        step={1}
        title="Choose Tournament Format"
        compactTitle="New Tournament"
        onBack={() => router.dismissTo({ pathname: "/g/[groupId]", params: { groupId } })}
      >
        <View style={styles.formats}>
          {FORMATS.map((option) => (
            <Card key={option.format} tone="white" style={styles.card}>
              <View style={styles.copy}>
                <RellyText variant="display" accessibilityRole="header" style={styles.title}>
                  {option.title.toUpperCase()}
                </RellyText>
                <RellyText variant="bold" style={styles.description}>
                  {option.description}
                </RellyText>
              </View>
              <Button label={`Select ${option.title} →`} variant="dark" size="lg" onPress={() => chooseFormat(option.format)} />
            </Card>
          ))}
        </View>
      </CreateTournamentScreen>
    );
  }

  const isTeam = format === "team_dual";
  if (!dashboard) {
    const { error, refetch } = roster.query;
    return (
      <CreateTournamentScreen
        step={2}
        title={isTeam ? "Create Team Tournament" : "Create Division Tournament"}
        compactTitle="New Tournament"
        onBack={() => chooseFormat(undefined)}
      >
        {error ? (
          <>
            <AlertBanner message={error instanceof ApiClientError ? error.message : "Could not load the roster."} />
            <Button label="Try Again" variant="secondary" onPress={() => void refetch()} />
          </>
        ) : (
          <ActivityIndicator size="large" color={colors.ink} />
        )}
      </CreateTournamentScreen>
    );
  }

  const Form = isTeam ? TeamCreationForm : BracketCreationForm;
  return (
    <Form
      key={format}
      groupName={dashboard.group.name}
      roster={roster}
      creation={creation}
      onBack={() => chooseFormat(undefined)}
    />
  );
}

const styles = StyleSheet.create({
  formats: { gap: 16 },
  card: { gap: 12, padding: 20 },
  copy: { gap: 4 },
  title: { fontSize: 24, lineHeight: 32, color: colors.ink },
  description: { fontSize: 14, lineHeight: 19, color: shades.neutral700 },
});
