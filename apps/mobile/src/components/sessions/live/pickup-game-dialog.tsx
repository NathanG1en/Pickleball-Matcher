import { useMemo, useState } from "react";
import { Pressable, StyleSheet, TextInput, View } from "react-native";

import type { AttendanceRecord, PlayerRecord, RoundProposal, StartedRoundRecord } from "@relly/core";
import { computePlayerAvailability, swapPickupSlot, type PickupSlotState } from "@relly/core/sessions/pickup-game";
import { borders, colors, radii, spacing, tones, typography } from "@relly/design-tokens";
import { Button, CheckboxRow, Dialog, RellyText, SelectMenu } from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { errorMessage, type SessionWrites } from "./use-session-writes";

const EMPTY_SLOTS: PickupSlotState = { t1p1: "", t1p2: "", t2p1: "", t2p2: "" };

/** Modal to record a pickup game while waiting for courts or rounds to finish. */
export function AddPickupGameDialog({
  visible,
  onClose,
  groupId,
  sessionId,
  players,
  attendance,
  activeRound,
  activeProposal,
  writes,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly groupId: string;
  readonly sessionId: string;
  readonly players: readonly PlayerRecord[];
  readonly attendance: readonly AttendanceRecord[];
  readonly activeRound: StartedRoundRecord | null;
  readonly activeProposal: RoundProposal | null;
  readonly writes: SessionWrites;
}) {
  const { api } = useAuth();
  const [matchType, setMatchType] = useState<"doubles" | "singles">("doubles");
  const [slots, setSlots] = useState<PickupSlotState>(EMPTY_SLOTS);
  const [t1Score, setT1Score] = useState("");
  const [t2Score, setT2Score] = useState("");
  const [rated, setRated] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const presentPlayers = useMemo(() => {
    const presentIds = new Set(attendance.filter((a) => a.leftRound === null).map((a) => a.playerId));
    return players.filter((p) => p.active && presentIds.has(p.id));
  }, [players, attendance]);

  const availability = useMemo(
    () => computePlayerAvailability(activeRound, activeProposal),
    [activeRound, activeProposal],
  );

  const options = useMemo(() => {
    return presentPlayers
      .map((p) => {
        let tag = "";
        let priority = 2;
        if (availability.sitting.has(p.id)) {
          tag = " (Sitting Out)";
          priority = 0;
        } else if (availability.finished.has(p.id)) {
          tag = " (Finished Game)";
          priority = 1;
        } else if (availability.playing.has(p.id)) {
          tag = ` (Court ${availability.playing.get(p.id)})`;
          priority = 3;
        }
        return { value: p.id, label: `${p.name}${tag}`, priority };
      })
      .sort((a, b) => a.priority - b.priority || a.label.localeCompare(b.label));
  }, [presentPlayers, availability]);

  const pickSlot = (key: keyof PickupSlotState, val: string) => {
    setError(null);
    setSlots((prev) => swapPickupSlot(prev, key, val));
  };

  const submit = async () => {
    setError(null);
    const team1PlayerIds = matchType === "doubles" ? [slots.t1p1, slots.t1p2].filter(Boolean) : [slots.t1p1].filter(Boolean);
    const team2PlayerIds = matchType === "doubles" ? [slots.t2p1, slots.t2p2].filter(Boolean) : [slots.t2p1].filter(Boolean);
    const expected = matchType === "doubles" ? 2 : 1;
    if (team1PlayerIds.length !== expected || team2PlayerIds.length !== expected) {
      setError(`Please select ${expected} player${expected > 1 ? "s" : ""} for each team.`);
      return;
    }
    const s1 = parseInt(t1Score, 10);
    const s2 = parseInt(t2Score, 10);
    if (Number.isNaN(s1) || Number.isNaN(s2) || s1 < 0 || s2 < 0) {
      setError("Please enter valid non-negative points for both teams.");
      return;
    }
    if (s1 === s2) {
      setError("Ties are not allowed. Please enter a winning score and losing score.");
      return;
    }
    setSubmitting(true);
    try {
      await api.sessions.recordPickupGame(groupId, sessionId, {
        team1PlayerIds,
        team2PlayerIds,
        team1Score: s1,
        team2Score: s2,
        rated,
      });
      setSlots(EMPTY_SLOTS);
      setT1Score("");
      setT2Score("");
      await writes.refresh();
      onClose();
    } catch (failure) {
      setError(errorMessage(failure, "Failed to record pickup game."));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      visible={visible}
      onClose={() => !submitting && onClose()}
      title="Add Pickup Game"
      description="Record a pickup match played while waiting for other courts or rounds to finish."
      dismissable={!submitting}
    >
      <View style={styles.typeSwitch}>
        {(["doubles", "singles"] as const).map((mode) => (
          <Pressable
            key={mode}
            accessibilityRole="button"
            accessibilityState={{ selected: matchType === mode }}
            onPress={() => {
              setMatchType(mode);
              if (mode === "singles") setSlots((prev) => ({ ...prev, t1p2: "", t2p2: "" }));
              setError(null);
            }}
          >
            <View style={[styles.typeBtn, mode === "singles" && styles.typeBtnRule, matchType === mode && styles.typeBtnOn]}>
              <RellyText variant="bold" style={[styles.typeText, matchType === mode && styles.typeTextOn]}>
                {mode === "doubles" ? "Doubles (2v2)" : "Singles (1v1)"}
              </RellyText>
            </View>
          </Pressable>
        ))}
      </View>

      {error ? (
        <View style={styles.errorBox} accessibilityRole="alert">
          <RellyText variant="extrabold" style={styles.errorText}>{error}</RellyText>
        </View>
      ) : null}

      <View style={[styles.teamBox, styles.team1Box]}>
        <RellyText variant="display" style={styles.teamTitle}>TEAM 1</RellyText>
        <SelectMenu label="Team 1 Player 1" placeholder="Select Player 1..." options={options} value={slots.t1p1} onChange={(v) => pickSlot("t1p1", v)} />
        {matchType === "doubles" ? (
          <SelectMenu label="Team 1 Player 2" placeholder="Select Player 2..." options={options} value={slots.t1p2} onChange={(v) => pickSlot("t1p2", v)} />
        ) : null}
        <View style={styles.scoreField}>
          <RellyText variant="bold" style={styles.scoreLabel}>Team 1 Points</RellyText>
          <TextInput
            value={t1Score}
            onChangeText={(v) => {
              setT1Score(v.replace(/[^0-9]/g, "").slice(0, 2));
              setError(null);
            }}
            keyboardType="number-pad"
            placeholder="e.g. 11"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Team 1 Score"
            style={styles.scoreInput}
          />
        </View>
      </View>

      <View style={[styles.teamBox, styles.team2Box]}>
        <RellyText variant="display" style={styles.teamTitle}>TEAM 2</RellyText>
        <SelectMenu label="Team 2 Player 1" placeholder="Select Player 1..." options={options} value={slots.t2p1} onChange={(v) => pickSlot("t2p1", v)} />
        {matchType === "doubles" ? (
          <SelectMenu label="Team 2 Player 2" placeholder="Select Player 2..." options={options} value={slots.t2p2} onChange={(v) => pickSlot("t2p2", v)} />
        ) : null}
        <View style={styles.scoreField}>
          <RellyText variant="bold" style={styles.scoreLabel}>Team 2 Points</RellyText>
          <TextInput
            value={t2Score}
            onChangeText={(v) => {
              setT2Score(v.replace(/[^0-9]/g, "").slice(0, 2));
              setError(null);
            }}
            keyboardType="number-pad"
            placeholder="e.g. 9"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Team 2 Score"
            style={styles.scoreInput}
          />
        </View>
      </View>

      <CheckboxRow
        label="Count toward player ratings & session leaderboard"
        checked={rated}
        onChange={setRated}
      />

      <View style={styles.actions}>
        <Button label="Cancel" variant="secondary" size="sm" disabled={submitting} onPress={onClose} />
        <Button label={submitting ? "Saving..." : "Submit Game"} size="sm" loading={submitting} onPress={() => void submit()} />
      </View>
    </Dialog>
  );
}

const styles = StyleSheet.create({
  typeSwitch: {
    flexDirection: "row",
    alignSelf: "flex-start",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    overflow: "hidden",
  },
  typeBtn: { paddingHorizontal: 14, paddingVertical: 8, backgroundColor: colors.white },
  typeBtnRule: { borderLeftWidth: borders.default, borderLeftColor: colors.ink },
  typeBtnOn: { backgroundColor: colors.accent },
  typeText: { fontSize: 13, color: colors.mutedStrong },
  typeTextOn: { color: colors.ink },
  errorBox: {
    padding: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.danger,
  },
  errorText: { fontSize: 12, color: colors.ink },
  teamBox: {
    padding: 14,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    gap: 10,
  },
  team1Box: { backgroundColor: tones.accentTint },
  team2Box: { backgroundColor: tones.warningTint },
  teamTitle: { fontSize: 15, color: colors.ink },
  scoreField: { gap: 4 },
  scoreLabel: { fontSize: 12, color: colors.ink },
  scoreInput: {
    minHeight: 42,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    textAlign: "center",
    fontFamily: "JetBrainsMono_700Bold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm },
});
