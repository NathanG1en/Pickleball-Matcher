import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import type { PastSessionSummary } from "@relly/api-client";
import { formatCourtDuration } from "@relly/core/domain/session-summary";
import { borders, colors, radii } from "@relly/design-tokens";
import { BottomSheet, Button, RellyText } from "@/components/ui";

/**
 * 1:1 match of `apps/web/src/components/groups/session-summary-sheet.tsx`:
 * Status pill, 3 stat tiles (Players, Games, Court Time), Top Duo, Closest Matches,
 * `View Full Session →`, and `Done`.
 */
export function SessionSummarySheet({
  session,
  groupId,
  onClose,
}: {
  readonly session: PastSessionSummary | null;
  readonly groupId: string;
  readonly onClose: () => void;
}) {
  const router = useRouter();
  if (!session) return null;

  const formattedDate = new Date(session.startedAt)
    .toLocaleDateString("en-US", { month: "short", day: "numeric" })
    .toUpperCase();
  const courtTime = formatCourtDuration(session.startedAt, session.endedAt);

  return (
    <BottomSheet
      visible={Boolean(session)}
      onClose={onClose}
      title="SESSION SUMMARY"
      subtitle={`${formattedDate} · ${session.status === "completed" ? "COMPLETED" : "IN PROGRESS"}`}
      footer={
        <View style={styles.footerStack}>
          <Button
            label="View Full Session →"
            variant="secondary"
            size="lg"
            onPress={() => {
              const sid = session.id;
              onClose();
              router.push({
                pathname: "/g/[groupId]/sessions/[sessionId]",
                params: { groupId, sessionId: sid },
              });
            }}
          />
          <Button label="Done" variant="ghost" onPress={onClose} />
        </View>
      }
    >
      <View style={styles.tilesRow}>
        <View style={styles.tile}>
          <RellyText variant="display" style={styles.tileNum}>
            {session.playerCount}
          </RellyText>
          <RellyText variant="bold" style={styles.tileLabel}>
            PLAYERS
          </RellyText>
        </View>
        <View style={styles.tile}>
          <RellyText variant="display" style={styles.tileNum}>
            {session.totalGames}
          </RellyText>
          <RellyText variant="bold" style={styles.tileLabel}>
            GAMES
          </RellyText>
        </View>
        <View style={[styles.tile, styles.tileAccent]}>
          <RellyText variant="display" style={styles.tileNum}>
            {courtTime}
          </RellyText>
          <RellyText variant="bold" style={styles.tileLabelInk}>
            COURT TIME
          </RellyText>
        </View>
      </View>

      {session.topDuo ? (
        <View style={styles.infoCardRow}>
          <View style={styles.flex}>
            <RellyText variant="extrabold" style={styles.cardMicro}>
              TOP DUO
            </RellyText>
            <RellyText variant="extrabold" style={styles.duoName} numberOfLines={1}>
              {session.topDuo.label}
            </RellyText>
          </View>
          <View style={styles.recordPill}>
            <RellyText variant="mono" style={styles.recordText}>
              {session.topDuo.wins}W – {session.topDuo.losses}L
            </RellyText>
          </View>
        </View>
      ) : null}

      {session.closestMatches.length > 0 ? (
        <View style={styles.infoCard}>
          <RellyText variant="extrabold" style={styles.cardMicro}>
            CLOSEST MATCHES
          </RellyText>
          <View style={styles.matchesList}>
            {session.closestMatches.map((m) => (
              <View key={m.id} style={styles.matchRow}>
                <RellyText variant="bold" style={styles.matchLabel} numberOfLines={1}>
                  {m.label}
                </RellyText>
                <RellyText variant="mono" style={styles.matchScore}>
                  {m.score}
                </RellyText>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  footerStack: { gap: 8 },
  tilesRow: { flexDirection: "row", gap: 10 },
  tile: {
    flex: 1,
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: "center",
    gap: 2,
  },
  tileAccent: { backgroundColor: colors.accent },
  tileNum: { fontSize: 26, lineHeight: 28, color: colors.ink },
  tileLabel: { fontSize: 10, letterSpacing: 0.4, color: colors.mutedStrong },
  tileLabelInk: { fontSize: 10, letterSpacing: 0.4, color: colors.ink },
  infoCardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 14,
  },
  infoCard: {
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 14,
    gap: 8,
  },
  cardMicro: { fontSize: 11, letterSpacing: 0.4, color: colors.mutedStrong },
  duoName: { fontSize: 15, color: colors.ink, marginTop: 2 },
  recordPill: {
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  recordText: { fontSize: 12, color: colors.ink },
  matchesList: { gap: 6 },
  matchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  matchLabel: { flex: 1, fontSize: 13, color: colors.ink },
  matchScore: { fontSize: 13, color: colors.ink },
});
