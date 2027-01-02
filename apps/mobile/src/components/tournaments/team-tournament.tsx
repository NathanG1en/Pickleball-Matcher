import { useState } from "react";
import { StyleSheet, View } from "react-native";

import type { ApiTournament } from "@relly/api-client";
import { computeTeamScore, type TeamTournamentLine } from "@relly/core";
import { borders, colors, radii } from "@relly/design-tokens";
import { Button, RellyText, TrophyIcon } from "@/components/ui";
import { shades, shared } from "./styles";
import { AddLineDialog, LineScoreDialog } from "./team-line-dialogs";
import { TournamentScreen } from "./tournament-screen";
import { useTournamentChanges } from "./use-tournament-changes";

const TEAM_COLORS = [
  { text: shades.team1, soft: shades.team1Soft },
  { text: shades.team2, soft: shades.team2Soft },
] as const;

const LINE_STATUS = {
  completed: { label: "Final", color: colors.accent },
  in_progress: { label: "Live", color: shades.live },
  pending: { label: "Pending", color: shades.neutral100 },
} as const;

/** Team scoreboard and match lines, matching `team-tournament-manager.tsx` on web. */
export function TeamTournament({
  tournament,
  players,
  canOrganize,
}: {
  readonly tournament: ApiTournament;
  readonly players: readonly { readonly id: string; readonly name: string }[];
  readonly canOrganize: boolean;
}) {
  const changes = useTournamentChanges(tournament);
  const { save, pending } = changes;
  const [scoring, setScoring] = useState<TeamTournamentLine | null>(null);
  const [addingLine, setAddingLine] = useState(false);
  const [dialogError, setDialogError] = useState<string | null>(null);

  const { id, groupId } = tournament;
  const teams = tournament.teamData?.teams.slice(0, 2) ?? [];
  const lines = tournament.teamData?.lines ?? [];
  const summary = computeTeamScore(tournament);
  const winner = tournament.status === "completed" ? teams.find((team) => team.id === summary.leaderTeamId) : undefined;
  const names = new Map(players.map((player) => [player.id, player.name]));
  const lineup = (ids: readonly string[]) =>
    ids.length ? ids.map((playerId) => names.get(playerId) ?? "Unknown").join(" & ") : "TBD";

  async function saveScore(line: TeamTournamentLine, team1Score: number | null, team2Score: number | null) {
    setDialogError(null);
    const saved = await save(
      (api) => api.updateLine(groupId, id, line.id, { team1Score, team2Score }),
      "Failed to save line score.",
      setDialogError,
    );
    if (saved) setScoring(null);
  }

  async function addLine(name: string, type: "doubles" | "singles") {
    setDialogError(null);
    const saved = await save(
      (api) => api.addLine(groupId, id, { name, type, team1PlayerIds: [], team2PlayerIds: [] }),
      "Failed to add line.",
      setDialogError,
    );
    if (saved) setAddingLine(false);
  }

  const teamBanner = (index: 0 | 1) => {
    const team = teams[index]!;
    const score = summary.teamScores[team.id];
    return (
      <View style={styles.team}>
        <View style={[styles.teamTag, { backgroundColor: TEAM_COLORS[index].text }]}>
          <RellyText variant="bold" style={styles.teamTagText}>
            Team {index + 1}
          </RellyText>
        </View>
        <RellyText variant="display" style={styles.teamName} numberOfLines={1}>
          {team.name.toUpperCase()}
        </RellyText>
        <RellyText variant="display" style={[styles.wins, { color: TEAM_COLORS[index].text }]}>
          {score?.wins ?? 0}
        </RellyText>
        <RellyText variant="bold" style={shared.meta}>
          {score?.points ?? 0} total points
        </RellyText>
      </View>
    );
  };

  return (
    <TournamentScreen
      tournament={tournament}
      canOrganize={canOrganize}
      changes={changes}
      activeLabel="Active"
      finishLabel="Finish Tournament"
      subtitle={`Team Clash · ${summary.completedLinesCount} of ${summary.totalLinesCount} lines completed`}
    >
      {teams.length === 2 ? (
        <View style={styles.scoreboard}>
          <View style={styles.teams}>
            {teamBanner(0)}
            <View style={styles.versus}>
              <RellyText variant="bold" style={shared.meta}>
                {summary.isTied ? "TIED" : "VS"}
              </RellyText>
            </View>
            {teamBanner(1)}
          </View>
          {winner ? (
            <View style={[styles.winnerRow, shared.rule]}>
              <View style={styles.winnerPill}>
                <TrophyIcon size={16} strokeWidth={2.5} />
                <RellyText variant="bold" style={shared.fieldLabel}>
                  Winner: {winner.name}
                </RellyText>
              </View>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={styles.section}>
        <View style={[shared.spread, styles.sectionHeader]}>
          <RellyText variant="display" accessibilityRole="header" style={styles.sectionTitle}>
            {"MATCH LINES & COURTS"}
          </RellyText>
          {canOrganize ? (
            <Button
              label="+ Add Deciding Line"
              size="sm"
              variant="secondary"
              onPress={() => {
                setDialogError(null);
                setAddingLine(true);
              }}
              style={styles.smallButton}
            />
          ) : null}
        </View>

        {lines.map((line) => {
          const status = LINE_STATUS[line.status];
          const sides = [
            { ids: line.team1PlayerIds, score: line.team1Score, other: line.team2Score },
            { ids: line.team2PlayerIds, score: line.team2Score, other: line.team1Score },
          ];
          return (
            <View key={line.id} style={styles.line}>
              <View style={shared.spread}>
                <View style={[shared.row, shared.flex]}>
                  <View style={styles.tag}>
                    <RellyText variant="bold" style={shared.fieldLabel}>
                      {line.type === "doubles" ? "2v2 Doubles" : "1v1 Singles"}
                    </RellyText>
                  </View>
                  <RellyText variant="display" style={styles.lineName} numberOfLines={2}>
                    {line.name.toUpperCase()}
                  </RellyText>
                </View>
                <View style={[styles.tag, { backgroundColor: status.color }]}>
                  <RellyText variant="bold" style={shared.fieldLabel}>
                    {status.label}
                  </RellyText>
                </View>
              </View>

              {sides.map((side, index) => {
                const won = line.status === "completed" && (side.score ?? 0) > (side.other ?? 0);
                const color = TEAM_COLORS[index as 0 | 1];
                return (
                  <View key={index} style={[styles.side, won && { backgroundColor: color.soft }]}>
                    <View style={shared.flex}>
                      <RellyText variant="bold" style={[styles.sideText, { color: color.text }]}>
                        {teams[index]?.name}
                      </RellyText>
                      <RellyText variant="extrabold" style={styles.sideText}>
                        {lineup(side.ids)}
                      </RellyText>
                    </View>
                    <RellyText variant="display" style={styles.lineScore}>
                      {side.score ?? "—"}
                    </RellyText>
                  </View>
                );
              })}

              {canOrganize ? (
                <View style={styles.lineAction}>
                  <Button
                    label={line.status === "completed" ? "Edit Score & Players" : "Enter Score →"}
                    size="sm"
                    variant="dark"
                    onPress={() => {
                      setDialogError(null);
                      setScoring(line);
                    }}
                    style={styles.smallButton}
                  />
                </View>
              ) : null}
            </View>
          );
        })}
      </View>

      {scoring ? (
        <LineScoreDialog
          line={scoring}
          teamNames={[teams[0]?.name ?? "Team 1", teams[1]?.name ?? "Team 2"]}
          pending={pending}
          error={dialogError}
          onSave={(first, second) => void saveScore(scoring, first, second)}
          onClose={() => setScoring(null)}
        />
      ) : null}
      {addingLine ? (
        <AddLineDialog
          initialName={`Line ${lines.length + 1} - Dreambreaker`}
          pending={pending}
          error={dialogError}
          onSave={(name, type) => void addLine(name, type)}
          onClose={() => setAddingLine(false)}
        />
      ) : null}
    </TournamentScreen>
  );
}

const styles = StyleSheet.create({
  scoreboard: {
    gap: 16,
    padding: 20,
    borderRadius: radii.sheet,
    borderWidth: 4,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  teams: { flexDirection: "row", alignItems: "center", gap: 12 },
  team: { flex: 1, alignItems: "center", gap: 4 },
  teamTag: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.ink,
  },
  teamTagText: { fontSize: 12, lineHeight: 16, color: colors.white },
  teamName: { fontSize: 20, lineHeight: 28, color: colors.ink },
  wins: { fontSize: 36, lineHeight: 40 },
  versus: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: shades.neutral100,
  },
  winnerRow: { alignItems: "center", paddingTop: 8 },
  winnerPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  section: { gap: 12 },
  sectionHeader: { flexWrap: "wrap", marginBottom: 4 },
  sectionTitle: { fontSize: 20, lineHeight: 28, color: colors.ink },
  smallButton: { paddingHorizontal: 12 },
  line: {
    gap: 12,
    padding: 16,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  tag: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: shades.neutral100,
  },
  lineName: { flexShrink: 1, fontSize: 16, lineHeight: 24, color: colors.ink },
  side: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: shades.neutral50,
  },
  sideText: { fontSize: 12, lineHeight: 20, color: colors.ink },
  lineScore: { fontSize: 20, lineHeight: 28, color: colors.ink },
  lineAction: { flexDirection: "row", justifyContent: "flex-end", paddingTop: 8 },
});
