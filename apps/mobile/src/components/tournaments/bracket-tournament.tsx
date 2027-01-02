import * as Haptics from "expo-haptics";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { ApiTournament } from "@relly/api-client";
import { TOURNAMENT_DIVISION_LABELS, type TournamentDivision, type TournamentMatch } from "@relly/core";
import { borders, colors, radii } from "@relly/design-tokens";
import { Button, ConfirmDialog, RellyText, ShuffleIcon } from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";
import {
  bracketChampion,
  bracketRounds,
  keepUnchangedDrafts,
  parseBracketScores,
  savedScores,
  type ScoreDrafts,
} from "@/lib/tournament-view";
import { BracketMatchCard } from "./bracket-match-card";
import { ChampionBanner } from "./champion-banner";
import { EditMatchDialog, type MatchEdit } from "./edit-match-dialog";
import { shades, shared } from "./styles";
import { TournamentScreen } from "./tournament-screen";
import { useTournamentChanges } from "./use-tournament-changes";

/** Division brackets, matching `tournament-bracket-manager.tsx` on web. */
export function BracketTournament({
  tournament,
  canOrganize,
}: {
  readonly tournament: ApiTournament;
  readonly canOrganize: boolean;
}) {
  const changes = useTournamentChanges(tournament);
  const { save, pending } = changes;
  const { id, groupId } = tournament;
  const divisions = tournament.divisions.length
    ? tournament.divisions
    : (Object.keys(tournament.brackets) as TournamentDivision[]);
  const [chosenDivision, setChosenDivision] = useState<TournamentDivision | null>(null);
  const division = chosenDivision && divisions.includes(chosenDivision) ? chosenDivision : divisions[0] ?? "mens_singles";
  const [drafts, setDrafts] = useState<ScoreDrafts>({});
  const [matchError, setMatchError] = useState<{ readonly matchId: string; readonly message: string } | null>(null);
  const [editing, setEditing] = useState<TournamentMatch | null>(null);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmingReshuffle, setConfirmingReshuffle] = useState(false);

  const bracket = tournament.brackets[division];
  const participants = bracket?.participants ?? [];
  const byId = new Map(participants.map((participant) => [participant.id, participant]));
  const rounds = bracketRounds(bracket);
  const champion = bracketChampion(bracket);
  const divisionLabel = TOURNAMENT_DIVISION_LABELS[division];

  function applySaved(saved: ApiTournament) {
    setDrafts((old) => keepUnchangedDrafts(old, bracket, saved.brackets[division]));
  }

  async function recordMatch(matchId: string, winnerId: string | null, scores: readonly [number, number] | null) {
    setMatchError(null);
    const saved = await save(
      (api) =>
        api.recordMatch(groupId, id, matchId, {
          division,
          winnerId,
          score1: scores?.[0] ?? null,
          score2: scores?.[1] ?? null,
        }),
      "Failed to update match.",
      (message) => setMatchError({ matchId, message }),
    );
    if (saved) applySaved(saved);
    return saved;
  }

  function saveScores(match: TournamentMatch) {
    const parsed = parseBracketScores(drafts[match.id] ?? savedScores(match));
    if (!parsed.ok || !parsed.scores) {
      const message = parsed.ok ? "Please enter scores for both participants." : parsed.error;
      return setMatchError({ matchId: match.id, message });
    }
    const [first, second] = parsed.scores;
    void recordMatch(match.id, first > second ? match.participant1Id : match.participant2Id, parsed.scores);
  }

  async function resetWinner(matchId: string) {
    if (await recordMatch(matchId, null, null)) {
      setDrafts((old) => Object.fromEntries(Object.entries(old).filter(([key]) => key !== matchId)));
    }
  }

  async function saveEdit(match: TournamentMatch, edit: MatchEdit) {
    setEditError(null);
    const saved = await save(
      async (api) => {
        for (const [slot, before, after] of [
          [1, match.participant1Id, edit.participant1Id],
          [2, match.participant2Id, edit.participant2Id],
        ] as const) {
          if (before !== after) await api.editSlot(groupId, id, match.id, { division, slot, newParticipantId: after });
        }
        const stillPlaying = [edit.participant1Id, edit.participant2Id].includes(match.winnerId);
        const winnerId = edit.scores
          ? edit.scores[0] > edit.scores[1] ? edit.participant1Id : edit.participant2Id
          : stillPlaying ? match.winnerId : null;
        return api.recordMatch(groupId, id, match.id, {
          division,
          winnerId,
          score1: edit.scores?.[0] ?? null,
          score2: edit.scores?.[1] ?? null,
        });
      },
      "Failed to save match edits.",
      setEditError,
    );
    if (!saved) return;
    applySaved(saved);
    setEditing(null);
  }

  async function reshuffle() {
    setConfirmingReshuffle(false);
    if (await save((api) => api.reshuffleDivision(groupId, id, division), "Failed to reshuffle matchups.")) {
      setDrafts({});
      setMatchError(null);
    }
  }

  return (
    <TournamentScreen
      tournament={tournament}
      canOrganize={canOrganize}
      changes={changes}
      activeLabel="Active Tournament"
      finishLabel="Mark Finished"
      subtitle={`${tournament.divisions.length} Division${tournament.divisions.length === 1 ? "" : "s"} · Single Elimination Bracket`}
      headerFooter={
        divisions.length > 1 ? (
          <View style={[styles.divisions, shared.rule]} accessibilityRole="tablist">
            {divisions.map((item) => {
              const active = item === division;
              return (
                <Pressable
                  key={item}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => {
                    void Haptics.selectionAsync();
                    setChosenDivision(item);
                  }}
                >
                  <View style={[styles.division, active && styles.divisionActive]}>
                    <RellyText variant="bold" style={[styles.divisionText, active && styles.ink]}>
                      {TOURNAMENT_DIVISION_LABELS[item]}
                    </RellyText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ) : undefined
      }
    >
      {champion ? (
        <ChampionBanner
          key={`${division}:${champion.id}`}
          divisionLabel={divisionLabel}
          name={champion.name}
          onceKey={`${id}:${division}:${champion.id}`}
        />
      ) : null}

      <View style={[shared.heavyCard, styles.toolbar]}>
        <View>
          <RellyText variant="display" style={styles.toolbarTitle}>
            {divisionLabel.toUpperCase()}
          </RellyText>
          <RellyText variant="bold" style={shared.meta}>
            {participants.length} Entrants · {rounds.length} Rounds
          </RellyText>
        </View>
        {canOrganize ? (
          <Button
            label="Reshuffle Matchups"
            size="sm"
            variant="secondary"
            leftIcon={<ShuffleIcon size={14} />}
            disabled={pending}
            onPress={() => setConfirmingReshuffle(true)}
            style={styles.reshuffle}
          />
        ) : null}
      </View>

      {rounds.length === 0 ? (
        <View style={[shared.heavyCard, styles.empty]}>
          <RellyText variant="display" style={styles.toolbarTitle}>
            NO MATCHUPS IN THIS DIVISION YET
          </RellyText>
          {canOrganize ? (
            <Button
              label="Generate Matchups"
              size="sm"
              leftIcon={<ShuffleIcon size={14} />}
              disabled={pending}
              onPress={() => setConfirmingReshuffle(true)}
            />
          ) : null}
        </View>
      ) : (
        <View style={styles.rounds}>
          {rounds.map((round) => (
            <View key={round.number} style={styles.round}>
              <View style={shared.row}>
                <View style={styles.roundPill}>
                  <RellyText variant="bold" style={styles.roundName}>
                    {round.name}
                  </RellyText>
                </View>
                <RellyText variant="bold" style={shared.meta}>
                  {round.matches.length} {round.matches.length === 1 ? "Match" : "Matches"}
                </RellyText>
              </View>
              {round.matches.map((match) => (
                <BracketMatchCard
                  key={match.id}
                  match={match}
                  isFinals={round.isFinals}
                  participants={[byId.get(match.participant1Id ?? ""), byId.get(match.participant2Id ?? "")]}
                  canOrganize={canOrganize}
                  pending={pending}
                  scores={drafts[match.id] ?? savedScores(match)}
                  error={matchError?.matchId === match.id ? matchError.message : undefined}
                  onScoresChange={(scores) => setDrafts((old) => ({ ...old, [match.id]: scores }))}
                  onSave={() => saveScores(match)}
                  onReset={() => void resetWinner(match.id)}
                  onEdit={() => {
                    setEditError(null);
                    setEditing(match);
                  }}
                />
              ))}
            </View>
          ))}
        </View>
      )}

      {editing ? (
        <EditMatchDialog
          match={editing}
          participants={participants}
          initialScores={drafts[editing.id] ?? savedScores(editing)}
          pending={pending}
          error={editError}
          onError={setEditError}
          onSave={(edit) => void saveEdit(editing, edit)}
          onClose={() => setEditing(null)}
        />
      ) : null}
      <ConfirmDialog
        visible={confirmingReshuffle}
        onClose={() => setConfirmingReshuffle(false)}
        onConfirm={() => void reshuffle()}
        title="Reshuffle Round 1?"
        description="Reset all entered scores in this division and draw new Round 1 matchups?"
        confirmLabel="Reshuffle"
      />
    </TournamentScreen>
  );
}

const styles = StyleSheet.create({
  divisions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4, paddingTop: 16 },
  division: {
    minHeight: 36,
    justifyContent: "center",
    paddingHorizontal: 14,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: shades.neutral300,
    backgroundColor: colors.white,
  },
  divisionActive: { borderColor: colors.ink, backgroundColor: colors.accent, boxShadow: hardShadow(3) },
  divisionText: { fontSize: 14, lineHeight: 20, color: shades.neutral700 },
  ink: { color: colors.ink },
  toolbar: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    padding: 16,
  },
  toolbarTitle: { fontSize: 18, lineHeight: 28, color: colors.ink },
  reshuffle: { paddingHorizontal: 12 },
  empty: { alignItems: "center", gap: 12, padding: 32 },
  rounds: { gap: 32 },
  round: { gap: 16 },
  roundPill: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: radii.control,
    backgroundColor: colors.ink,
  },
  roundName: { fontSize: 12, lineHeight: 16, color: colors.accent },
});
