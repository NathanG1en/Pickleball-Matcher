import { useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import { toTitleCase, type StartedRoundRecord } from "@relly/core";
import { borders, colors, radii, spacing, tones, typography } from "@relly/design-tokens";
import { Button, PencilIcon, RellyText } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { formatClock } from "@/lib/live-session";
import type { SessionWrites } from "./use-session-writes";

/** Completed rounds of an active session, with inline score editing for organizers. */
export function PastRoundsSection({
  groupId,
  sessionId,
  rounds,
  courtCount,
  playerNames,
  viewerPlayerId,
  canManage,
  writes,
}: {
  readonly groupId: string;
  readonly sessionId: string;
  readonly rounds: readonly StartedRoundRecord[];
  readonly courtCount: number;
  readonly playerNames: Readonly<Record<string, string>>;
  readonly viewerPlayerId: string | null;
  readonly canManage: boolean;
  readonly writes: SessionWrites;
}) {
  const { api } = useAuth();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [scores, setScores] = useState({ team1: "", team2: "" });
  const pastRounds = rounds.filter((r) => r.round.status === "completed");
  if (pastRounds.length === 0) return null;

  const startEdit = (match: StartedRoundRecord["matches"][number]) => {
    setEditingId(match.id);
    setScores({
      team1: match.team1Score !== null ? String(match.team1Score) : "",
      team2: match.team2Score !== null ? String(match.team2Score) : "",
    });
  };

  const saveEdit = (match: StartedRoundRecord["matches"][number]) => {
    const s1 = Number(scores.team1);
    const s2 = Number(scores.team2);
    if (!scores.team1.trim() || !scores.team2.trim() || Number.isNaN(s1) || Number.isNaN(s2) || s1 === s2) {
      writes.setError("Enter valid non-tied scores.");
      return;
    }
    void writes
      .run(
        () => api.sessions.recordResult(groupId, sessionId, match.id, { team1Score: s1, team2Score: s2, matchVersion: match.version }),
        "Failed to update match score.",
      )
      .then((saved) => {
        if (saved) setEditingId(null);
      });
  };

  const cancelEditMatch = (match: StartedRoundRecord["matches"][number]) => {
    void writes
      .run(() => api.sessions.cancelMatch(groupId, sessionId, match.id), "Failed to cancel match.")
      .then((saved) => {
        if (saved) setEditingId(null);
      });
  };

  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <View style={styles.accentBar} />
        <RellyText variant="display" style={styles.sectionTitle}>PAST ROUNDS</RellyText>
      </View>

      {pastRounds.map((past) => (
        <View key={past.round.id} style={styles.roundBlock}>
          <View style={styles.roundDivider}>
            <View style={styles.roundPill}>
              <RellyText variant="display" style={styles.roundPillText}>ROUND {past.round.roundNumber}</RellyText>
            </View>
            <View style={styles.dividerLine} />
          </View>

          {past.sits.length > 0 ? (
            <RellyText variant="bold" style={styles.sitsText}>
              Sitting out: {past.sits.map((s) => toTitleCase(playerNames[s.playerId] ?? s.playerId)).join(", ")}
            </RellyText>
          ) : null}

          <View style={styles.matchesStack}>
            {past.matches.map((match) => {
              const isEditing = editingId === match.id;
              const t1 = past.matchPlayers
                .filter((mp) => mp.matchId === match.id && mp.team === 1)
                .map((mp) => ({ id: mp.playerId, name: toTitleCase(playerNames[mp.playerId] ?? mp.playerId) }));
              const t2 = past.matchPlayers
                .filter((mp) => mp.matchId === match.id && mp.team === 2)
                .map((mp) => ({ id: mp.playerId, name: toTitleCase(playerNames[mp.playerId] ?? mp.playerId) }));
              const isT1Win = match.team1Score !== null && match.team2Score !== null && match.team1Score > match.team2Score;
              const isT2Win = match.team1Score !== null && match.team2Score !== null && match.team2Score > match.team1Score;
              const endAt = match.completedAt ?? past.round.completedAt;

              if (match.status === "cancelled" && !isEditing) {
                return (
                  <View key={match.id} style={styles.cancelledCard}>
                    <RellyText variant="bold" style={styles.cancelledText}>
                      Court {match.courtNumber}{match.courtNumber > courtCount ? " · Pickup" : ""} — Cancelled
                    </RellyText>
                    {canManage ? (
                      <Pressable accessibilityRole="button" accessibilityLabel="Edit Result" hitSlop={8} onPress={() => startEdit(match)}>
                        <PencilIcon size={14} color={colors.mutedStrong} />
                      </Pressable>
                    ) : null}
                  </View>
                );
              }

              return (
                <View key={match.id} style={styles.matchCard}>
                  <View style={styles.matchHeader}>
                    <View style={styles.matchHeaderLeft}>
                      <RellyText variant="extrabold" style={styles.courtLabel}>Court {match.courtNumber}</RellyText>
                      {match.courtNumber > courtCount ? (
                        <View style={styles.pickupBadge}>
                          <RellyText variant="bold" style={styles.pickupText}>Pickup</RellyText>
                        </View>
                      ) : null}
                    </View>
                    <View style={styles.matchHeaderRight}>
                      {match.status === "completed" && (past.round.startedAt || endAt) ? (
                        <RellyText variant="bold" style={styles.timeText}>
                          {past.round.startedAt ? formatClock(new Date(past.round.startedAt)) : ""}
                          {past.round.startedAt && endAt ? " – " : ""}
                          {endAt ? formatClock(new Date(endAt)) : ""}
                        </RellyText>
                      ) : null}
                      {canManage && !isEditing ? (
                        <Pressable accessibilityRole="button" accessibilityLabel="Edit Result" hitSlop={8} onPress={() => startEdit(match)}>
                          <PencilIcon size={14} color={colors.mutedStrong} />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>

                  <TeamResultRow players={t1} score={match.team1Score ?? 0} isWinner={isT1Win} viewerId={viewerPlayerId} tone="team1" />
                  <TeamResultRow players={t2} score={match.team2Score ?? 0} isWinner={isT2Win} viewerId={viewerPlayerId} tone="team2" />

                  {isEditing ? (
                    <View style={styles.editRow}>
                      <TextInput
                        value={scores.team1}
                        onChangeText={(v) => setScores((p) => ({ ...p, team1: v.replace(/[^0-9]/g, "").slice(0, 2) }))}
                        keyboardType="number-pad"
                        placeholder="T1"
                        style={styles.editInput}
                      />
                      <RellyText variant="extrabold" style={styles.dash}>–</RellyText>
                      <TextInput
                        value={scores.team2}
                        onChangeText={(v) => setScores((p) => ({ ...p, team2: v.replace(/[^0-9]/g, "").slice(0, 2) }))}
                        keyboardType="number-pad"
                        placeholder="T2"
                        style={styles.editInput}
                      />
                      <Button label="Save Score" size="sm" disabled={writes.isPending} onPress={() => saveEdit(match)} />
                      {match.status !== "cancelled" ? (
                        <Button label="Cancel Match" variant="secondary" size="sm" disabled={writes.isPending} onPress={() => cancelEditMatch(match)} />
                      ) : null}
                      <Pressable accessibilityRole="button" onPress={() => setEditingId(null)}>
                        <RellyText variant="bold" style={styles.closeLink}>Close</RellyText>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

function TeamResultRow({
  players,
  score,
  isWinner,
  viewerId,
  tone,
}: {
  readonly players: readonly { readonly id: string; readonly name: string }[];
  readonly score: number;
  readonly isWinner: boolean;
  readonly viewerId: string | null;
  readonly tone: "team1" | "team2";
}) {
  const isViewer = Boolean(viewerId && players.some((p) => p.id === viewerId));
  return (
    <View style={[styles.resultRow, tone === "team1" ? styles.team1Bg : styles.team2Bg, isWinner && styles.winnerBorder]}>
      <View style={styles.resultNames}>
        <RellyText variant={isWinner ? "extrabold" : "bold"} style={styles.teamNameText}>
          {players.map((p) => p.name).join(" & ") || (tone === "team1" ? "Team 1" : "Team 2")}
        </RellyText>
        {isViewer ? (
          <View style={styles.youPill}>
            <RellyText variant="extrabold" style={styles.youText}>YOU</RellyText>
          </View>
        ) : null}
      </View>
      <RellyText variant="display" style={styles.resultScore}>{score}</RellyText>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.lg },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 10 },
  accentBar: {
    width: 6,
    height: 24,
    borderRadius: 3,
    backgroundColor: colors.accent,
    borderWidth: 1,
    borderColor: colors.ink,
  },
  sectionTitle: { fontSize: 24, lineHeight: 28, color: colors.ink },
  roundBlock: { gap: spacing.md },
  roundDivider: { flexDirection: "row", alignItems: "center", gap: 10 },
  roundPill: { backgroundColor: colors.ink, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 3 },
  roundPillText: { fontSize: 13, color: colors.white, letterSpacing: 0.4 },
  dividerLine: { flex: 1, height: 2, backgroundColor: tones.neutral300 },
  sitsText: { fontSize: 12, color: colors.mutedStrong },
  matchesStack: { gap: 10 },
  cancelledCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.control,
    backgroundColor: tones.neutral100,
    borderWidth: borders.default,
    borderColor: tones.neutral300,
  },
  cancelledText: { fontSize: 12, color: colors.mutedStrong },
  matchCard: {
    padding: 14,
    borderRadius: radii.card,
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    gap: 8,
  },
  matchHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  matchHeaderLeft: { flexDirection: "row", alignItems: "center", gap: 6 },
  matchHeaderRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  courtLabel: { fontSize: 13, color: colors.ink },
  pickupBadge: {
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 6,
    backgroundColor: tones.neutral200,
    borderWidth: 1,
    borderColor: tones.neutral400,
  },
  pickupText: { fontSize: 10, color: tones.neutral700 },
  timeText: { fontSize: 11, color: colors.muted },
  resultRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
  },
  team1Bg: { backgroundColor: colors.team1 },
  team2Bg: { backgroundColor: colors.team2 },
  winnerBorder: { borderWidth: 1.5, borderColor: colors.ink },
  resultNames: { flex: 1, flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  teamNameText: { fontSize: 13, color: colors.ink },
  youPill: { backgroundColor: colors.ink, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 },
  youText: { fontSize: 9, color: colors.accent },
  resultScore: { fontSize: 20, lineHeight: 22, color: colors.ink },
  editRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  editInput: {
    width: 56,
    minHeight: 38,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 8,
    backgroundColor: colors.white,
    textAlign: "center",
    fontFamily: "PlusJakartaSans_800ExtraBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  dash: { fontSize: 14, color: colors.ink },
  closeLink: { fontSize: 13, color: colors.mutedStrong, textDecorationLine: "underline", marginLeft: "auto" },
});
