import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import { toTitleCase, type PlayerRecord, type StartedRoundRecord } from "@relly/core";
import { formatElapsed } from "@relly/core/sessions/session-stats";
import { borders, colors, radii, tints } from "@relly/design-tokens";
import { PencilIcon, RellyText } from "@/components/ui";
import { formatTime } from "../session-data";
import { MatchTeamRow, ScoreInput, SmallButton } from "../session-parts";

type Match = StartedRoundRecord["matches"][number];

/** A match in a finished session's rounds, with its score editor for those who may revise it. */
export function HistoricalMatchCard({
  round,
  match,
  courtCount,
  playerMap,
  viewerPlayerId,
  canManage,
  canRevise,
  busy,
  onSave,
  onCancelMatch,
}: {
  readonly round: StartedRoundRecord;
  readonly match: Match;
  /** Courts numbered above this are pickup games. */
  readonly courtCount: number;
  readonly playerMap: ReadonlyMap<string, PlayerRecord>;
  readonly viewerPlayerId: string | null;
  readonly canManage: boolean;
  readonly canRevise: boolean;
  readonly busy: boolean;
  /** Both resolve to whether the change was saved. */
  readonly onSave: (match: Match, team1: string, team2: string) => Promise<boolean>;
  readonly onCancelMatch: (match: Match) => Promise<boolean>;
}) {
  const [scores, setScores] = useState<{ team1: string; team2: string } | null>(null);
  const cancelled = match.status === "cancelled";
  const pickup = match.courtNumber > courtCount;
  const startEdit = () =>
    setScores({ team1: String(match.team1Score ?? ""), team2: String(match.team2Score ?? "") });
  const closeWhenSaved = async (saving: Promise<boolean>) => {
    if (await saving) setScores(null);
  };

  if (cancelled && !scores) {
    return (
      <View style={styles.cancelled}>
        <RellyText variant="bold" style={styles.cancelledText}>
          Court {match.courtNumber}
          {pickup ? " · Pickup" : ""} — Cancelled
        </RellyText>
        {canManage ? <EditButton onPress={startEdit} /> : null}
      </View>
    );
  }

  const teamOf = (team: 1 | 2) =>
    (round.matchPlayers ?? [])
      .filter((entry) => entry.matchId === match.id && entry.team === team)
      .map(({ playerId }) => ({ id: playerId, name: toTitleCase(playerMap.get(playerId)?.name ?? playerId) }));
  const team1Score = match.team1Score ?? 0;
  const team2Score = match.team2Score ?? 0;
  const startedAt = round.round.startedAt;
  const endedAt = match.completedAt ?? round.round.completedAt;
  const times = [startedAt, endedAt].filter((time) => time != null).map((time) => formatTime(time)).join(" – ");

  return (
    <View style={styles.card}>
      <View style={styles.top}>
        <RellyText variant="extrabold" style={styles.court}>Court {match.courtNumber}</RellyText>
        {pickup ? (
          <View style={styles.pickup}>
            <RellyText variant="bold" style={styles.pickupText}>Pickup</RellyText>
          </View>
        ) : null}
        <RellyText variant="bold" style={styles.time}>
          {match.status === "completed"
            ? `${times}${startedAt && endedAt ? ` · ${formatElapsed(startedAt, endedAt)}` : ""}`
            : "In Play"}
        </RellyText>
        {(canManage || canRevise) && !scores ? <EditButton onPress={startEdit} /> : null}
      </View>
      <MatchTeamRow players={teamOf(1)} viewerPlayerId={viewerPlayerId} score={team1Score} isWinner={team1Score > team2Score} />
      <MatchTeamRow players={teamOf(2)} viewerPlayerId={viewerPlayerId} score={team2Score} isWinner={team2Score > team1Score} />
      {scores ? (
        <View style={styles.editor}>
          <ScoreInput
            accessibilityLabel="Team 1 score"
            placeholder="T1"
            value={scores.team1}
            onChangeText={(team1) => setScores({ ...scores, team1 })}
            style={styles.input}
          />
          <RellyText variant="extrabold" style={styles.court}>–</RellyText>
          <ScoreInput
            accessibilityLabel="Team 2 score"
            placeholder="T2"
            value={scores.team2}
            onChangeText={(team2) => setScores({ ...scores, team2 })}
            style={styles.input}
          />
          <SmallButton
            label="Save Score"
            tone="accent"
            disabled={busy}
            onPress={() => void closeWhenSaved(onSave(match, scores.team1, scores.team2))}
          />
          {!cancelled ? (
            <SmallButton label="Cancel Match" disabled={busy} onPress={() => void closeWhenSaved(onCancelMatch(match))} />
          ) : null}
          <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setScores(null)} style={styles.close}>
            <RellyText variant="bold" style={styles.closeText}>Close</RellyText>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function EditButton({ onPress }: { readonly onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Edit Result" hitSlop={10} onPress={onPress} style={styles.edit}>
      <PencilIcon size={14} color={colors.mutedStrong} strokeWidth={2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  cancelled: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: tints.neutralBorder,
    backgroundColor: tints.neutralBg,
  },
  cancelledText: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  card: {
    gap: 8,
    padding: 14,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  top: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 22 },
  court: { fontSize: 12, lineHeight: 17, color: colors.ink },
  pickup: { paddingHorizontal: 6, borderRadius: radii.pill, backgroundColor: tints.neutralBg },
  pickupText: { fontSize: 10, lineHeight: 15, color: colors.mutedStrong },
  time: { flex: 1, textAlign: "right", fontSize: 11, lineHeight: 16, color: colors.muted },
  edit: { padding: 4 },
  editor: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    paddingTop: 10,
    borderTopWidth: 2,
    borderTopColor: tints.neutralBg,
  },
  input: { width: 64 },
  close: { marginLeft: "auto" },
  closeText: { fontSize: 14, textDecorationLine: "underline", color: colors.mutedStrong },
});
