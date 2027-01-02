import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, StyleSheet, TextInput, View } from "react-native";

import type { AttendanceRecord, PlayerGender, PlayerRecord, SessionGame, SessionRecord } from "@relly/core";
import { borders, colors, radii, spacing, typography } from "@relly/design-tokens";
import {
  BackButton,
  BottomSheet,
  Button,
  Card,
  MobileScrollIconButton,
  PageHeader,
  PlayerAvatar,
  RellyText,
  Screen,
  TextField,
} from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";

export interface OpenPlayLiveViewProps {
  readonly session: SessionRecord;
  readonly players: readonly PlayerRecord[];
  readonly attendance: readonly AttendanceRecord[];
  readonly games: readonly SessionGame[];
  readonly viewerAccountId?: string | null;
  readonly keepAwake: boolean;
  readonly onToggleKeepAwake: () => void;
  readonly onJoinSelf: () => void;
  readonly onAddPlayerToSession: (playerId: string) => void;
  readonly onAddGuest: (input: { name: string; gender: PlayerGender }) => void;
  readonly onRecordGame: (input: {
    team1Ids: string[];
    team2Ids: string[];
    team1Score: number;
    team2Score: number;
  }) => void;
  readonly onEndSession: () => void;
  readonly submittingGame: boolean;
  readonly endingSession: boolean;
}

type FormatMode = "2v2" | "1v1" | "2v1";

/**
 * 1:1 match of Open Play Live Session in `docs/pages/sessions.md`:
 * - Unboxed header with `< Back`, `···` options BottomSheet (Keep Screen Awake + End Session)
 * - Checked-in Players (N) card with lime `+ Add` opening the Add Player or Guest BottomSheet
 * - Submit Game card with `Clear`, `[ 2v2 | 1v1 | 2v1 ]` toggle, Team 1 (soft lime) & Team 2 (soft cream)
 *   with `Win` button, player picker BottomSheet, and large numeric score box
 * - Games Played list with `All (N) | My Games` toggle
 */
export function OpenPlayLiveView({
  session,
  players,
  attendance,
  games,
  viewerAccountId,
  keepAwake,
  onToggleKeepAwake,
  onJoinSelf,
  onAddPlayerToSession,
  onAddGuest,
  onRecordGame,
  onEndSession,
  submittingGame,
  endingSession,
}: OpenPlayLiveViewProps) {
  const router = useRouter();
  const [format, setFormat] = useState<FormatMode>("2v2");
  const [team1Ids, setTeam1Ids] = useState<string[]>([]);
  const [team2Ids, setTeam2Ids] = useState<string[]>([]);
  const [score1, setScore1] = useState("");
  const [score2, setScore2] = useState("");
  const [gamesFilter, setGamesFilter] = useState<"all" | "mine">("all");
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [addTab, setAddTab] = useState<"find" | "guest">("find");
  const [guestName, setGuestName] = useState("");
  const [guestGender, setGuestGender] = useState<PlayerGender>("male");
  const [optionsSheetOpen, setOptionsSheetOpen] = useState(false);
  const [pickerTarget, setPickerTarget] = useState<{ team: 1 | 2; slot: number } | null>(null);

  const playerMap = useMemo(() => {
    const map = new Map<string, PlayerRecord>();
    for (const p of players) map.set(p.id, p);
    return map;
  }, [players]);

  const presentIds = useMemo(
    () => new Set(attendance.filter((a) => a.leftRound === null).map((a) => a.playerId)),
    [attendance],
  );
  const presentPlayers = useMemo(
    () => players.filter((p) => presentIds.has(p.id)),
    [players, presentIds],
  );
  const uncheckedPlayers = useMemo(
    () => players.filter((p) => !presentIds.has(p.id)),
    [players, presentIds],
  );

  const viewerPlayer = viewerAccountId
    ? players.find((p) => p.accountId === viewerAccountId)
    : undefined;
  const isViewerCheckedIn = viewerPlayer ? presentIds.has(viewerPlayer.id) : true;

  const team1Slots = format === "1v1" ? 1 : 2;
  const team2Slots = format === "2v2" ? 2 : 1;

  function assignSlot(team: 1 | 2, slot: number, playerId: string) {
    if (team === 1) {
      setTeam2Ids((prev) => prev.filter((id) => id !== playerId));
      setTeam1Ids((prev) => {
        const next = [...prev];
        next[slot] = playerId;
        return next.filter(Boolean).slice(0, team1Slots);
      });
    } else {
      setTeam1Ids((prev) => prev.filter((id) => id !== playerId));
      setTeam2Ids((prev) => {
        const next = [...prev];
        next[slot] = playerId;
        return next.filter(Boolean).slice(0, team2Slots);
      });
    }
    setPickerTarget(null);
  }

  function clearGameForm() {
    setTeam1Ids([]);
    setTeam2Ids([]);
    setScore1("");
    setScore2("");
  }

  const s1Num = Number(score1);
  const s2Num = Number(score2);
  const canSubmit =
    team1Ids.length === team1Slots &&
    team2Ids.length === team2Slots &&
    score1 !== "" &&
    score2 !== "" &&
    s1Num !== s2Num;

  const visibleGames = useMemo(() => {
    const completed = games
      .filter((g) => g.game.status === "completed")
      .map((g) => ({
        id: g.game.id,
        team1Ids: g.matchPlayers.filter((mp) => mp.team === 1).map((mp) => mp.playerId),
        team2Ids: g.matchPlayers.filter((mp) => mp.team === 2).map((mp) => mp.playerId),
        team1Score: g.game.team1Score,
        team2Score: g.game.team2Score,
      }));
    if (gamesFilter === "all" || !viewerPlayer) return completed;
    return completed.filter(
      (g) => g.team1Ids.includes(viewerPlayer.id) || g.team2Ids.includes(viewerPlayer.id),
    );
  }, [games, gamesFilter, viewerPlayer]);

  return (
    <Screen
      scrollHeader={{
        title: session.name || "Open Play",
        onBack: () => router.back(),
        backLabel: "Back to group",
        rightSlot: (
          <MobileScrollIconButton
            accessibilityLabel="Open session options"
            onPress={() => setOptionsSheetOpen(true)}
          >
            <RellyText variant="extrabold" style={styles.moreText}>
              ···
            </RellyText>
          </MobileScrollIconButton>
        ),
      }}
    >
      {/* Top Bar */}
      <PageHeader style={styles.topBar}>
        <BackButton label="Group" />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Open Play options"
          onPress={() => setOptionsSheetOpen(true)}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.moreBtn,
                {
                  boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                  transform: pressed
                    ? [{ translateX: 1 }, { translateY: 1 }]
                    : [{ translateX: 0 }, { translateY: 0 }],
                },
              ]}
            >
              <RellyText variant="extrabold" style={styles.moreText}>
                ···
              </RellyText>
            </View>
          )}
        </Pressable>
      </PageHeader>

      {/* Unboxed Header */}
      <View style={styles.headerBlock}>
        <View style={styles.eyebrowRow}>
          <View style={styles.limeDot} />
          <RellyText variant="extrabold" style={styles.eyebrow}>
            OPEN PLAY LIVE
          </RellyText>
        </View>
        <RellyText variant="display" style={styles.title}>
          {session.name || new Date(session.startedAt).toLocaleDateString()}
        </RellyText>
      </View>

      {!isViewerCheckedIn ? (
        <Button label="Join Open Play" size="lg" onPress={onJoinSelf} />
      ) : null}

      {/* Checked-in Players Card */}
      <Card style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <RellyText variant="display" style={styles.cardTitle}>
            CHECKED-IN PLAYERS ({presentPlayers.length})
          </RellyText>
          <Button label="+ Add" size="sm" onPress={() => setAddSheetOpen(true)} />
        </View>
        <View style={styles.chipWrap}>
          {presentPlayers.map((p) => (
            <View key={p.id} style={styles.playerChip}>
              <RellyText variant="bold" style={styles.chipName}>
                {p.name}
              </RellyText>
              <RellyText variant="mono" style={styles.chipRating}>
                {(p.rating / 400 + 1).toFixed(1)}
              </RellyText>
            </View>
          ))}
        </View>
      </Card>

      {/* Submit Game Card */}
      <Card style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <RellyText variant="display" style={styles.cardTitle}>
            SUBMIT GAME
          </RellyText>
          <Pressable onPress={clearGameForm} accessibilityRole="button">
            <RellyText variant="bold" style={styles.clearLink}>
              Clear
            </RellyText>
          </Pressable>
        </View>

        <View style={styles.formatRow}>
          {(["2v2", "1v1", "2v1"] as const).map((mode) => (
            <Pressable
              key={mode}
              onPress={() => {
                setFormat(mode);
                setTeam1Ids((prev) => prev.slice(0, mode === "1v1" ? 1 : 2));
                setTeam2Ids((prev) => prev.slice(0, mode === "2v2" ? 2 : 1));
              }}
            >
              <View style={[styles.formatPill, format === mode && styles.formatPillActive]}>
                <RellyText variant="extrabold" style={styles.formatText}>
                  {mode}
                </RellyText>
              </View>
            </Pressable>
          ))}
        </View>

        {/* Team 1 Block (soft lime) */}
        <View style={[styles.teamBlock, { backgroundColor: "#ECFF96" }]}>
          <View style={styles.teamHeaderRow}>
            <RellyText variant="extrabold" style={styles.teamLabel}>
              TEAM 1
            </RellyText>
            <Pressable
              onPress={() => {
                setScore1("11");
                if (!score2 || Number(score2) >= 11) setScore2("0");
              }}
            >
              <View
                style={[
                  styles.winBtn,
                  score1 !== "" && s1Num > s2Num && styles.winBtnActive,
                ]}
              >
                <RellyText
                  variant="extrabold"
                  style={[
                    styles.winBtnText,
                    score1 !== "" && s1Num > s2Num && styles.winBtnTextActive,
                  ]}
                >
                  {score1 !== "" && s1Num > s2Num ? "Won" : "Win"}
                </RellyText>
              </View>
            </Pressable>
          </View>
          <View style={styles.teamBodyRow}>
            <View style={styles.slotsCol}>
              {Array.from({ length: team1Slots }).map((_, slotIdx) => {
                const pid = team1Ids[slotIdx];
                return (
                  <Pressable
                    key={slotIdx}
                    onPress={() => setPickerTarget({ team: 1, slot: slotIdx })}
                  >
                    <View style={styles.slotPicker}>
                      <RellyText variant="bold" style={styles.slotText} numberOfLines={1}>
                        {pid ? playerMap.get(pid)?.name ?? "Player" : `Player ${slotIdx + 1}`}
                      </RellyText>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={score1}
              onChangeText={(t) => setScore1(t.replace(/[^0-9]/g, "").slice(0, 2))}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={colors.muted}
              style={styles.scoreInput}
            />
          </View>
        </View>

        {/* Team 2 Block (soft cream) */}
        <View style={[styles.teamBlock, { backgroundColor: "#FEF7C3" }]}>
          <View style={styles.teamHeaderRow}>
            <RellyText variant="extrabold" style={styles.teamLabel}>
              TEAM 2
            </RellyText>
            <Pressable
              onPress={() => {
                setScore2("11");
                if (!score1 || Number(score1) >= 11) setScore1("0");
              }}
            >
              <View
                style={[
                  styles.winBtn,
                  score2 !== "" && s2Num > s1Num && styles.winBtnActive,
                ]}
              >
                <RellyText
                  variant="extrabold"
                  style={[
                    styles.winBtnText,
                    score2 !== "" && s2Num > s1Num && styles.winBtnTextActive,
                  ]}
                >
                  {score2 !== "" && s2Num > s1Num ? "Won" : "Win"}
                </RellyText>
              </View>
            </Pressable>
          </View>
          <View style={styles.teamBodyRow}>
            <View style={styles.slotsCol}>
              {Array.from({ length: team2Slots }).map((_, slotIdx) => {
                const pid = team2Ids[slotIdx];
                return (
                  <Pressable
                    key={slotIdx}
                    onPress={() => setPickerTarget({ team: 2, slot: slotIdx })}
                  >
                    <View style={styles.slotPicker}>
                      <RellyText variant="bold" style={styles.slotText} numberOfLines={1}>
                        {pid ? playerMap.get(pid)?.name ?? "Player" : `Player ${slotIdx + 1}`}
                      </RellyText>
                    </View>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={score2}
              onChangeText={(t) => setScore2(t.replace(/[^0-9]/g, "").slice(0, 2))}
              keyboardType="number-pad"
              placeholder="0"
              placeholderTextColor={colors.muted}
              style={styles.scoreInput}
            />
          </View>
        </View>

        <Button
          label={submittingGame ? "Recording…" : "Record Game"}
          size="lg"
          loading={submittingGame}
          disabled={!canSubmit}
          onPress={() => {
            onRecordGame({
              team1Ids,
              team2Ids,
              team1Score: s1Num,
              team2Score: s2Num,
            });
            setScore1("");
            setScore2("");
          }}
        />
      </Card>

      {/* Games Played */}
      <View style={styles.gamesSection}>
        <View style={styles.cardHeaderRow}>
          <RellyText variant="display" style={styles.cardTitle}>
            GAMES PLAYED ({visibleGames.length})
          </RellyText>
          <View style={styles.filterWrap}>
            <Pressable onPress={() => setGamesFilter("all")}>
              <View style={[styles.filterItem, gamesFilter === "all" && styles.filterActive]}>
                <RellyText variant="bold" style={styles.filterText}>
                  All
                </RellyText>
              </View>
            </Pressable>
            <Pressable onPress={() => setGamesFilter("mine")}>
              <View style={[styles.filterItem, gamesFilter === "mine" && styles.filterActive]}>
                <RellyText variant="bold" style={styles.filterText}>
                  My Games
                </RellyText>
              </View>
            </Pressable>
          </View>
        </View>

        {visibleGames.length === 0 ? (
          <Card>
            <RellyText variant="body" style={styles.meta}>
              No games logged yet.
            </RellyText>
          </Card>
        ) : (
          visibleGames.map((g, idx) => {
            const t1Won = (g.team1Score ?? 0) > (g.team2Score ?? 0);
            return (
              <Card key={g.id} style={styles.matchCard}>
                <RellyText variant="extrabold" style={styles.matchMeta}>
                  GAME {idx + 1}
                </RellyText>
                <View style={styles.matchRow}>
                  <RellyText variant="bold" style={styles.matchTeam}>
                    {g.team1Ids.map((id) => playerMap.get(id)?.name ?? "Player").join(" & ")}
                  </RellyText>
                  <View style={[styles.scoreBadge, t1Won && styles.scoreBadgeWon]}>
                    <RellyText variant="mono" style={styles.scoreBadgeText}>
                      {g.team1Score ?? 0}
                    </RellyText>
                  </View>
                </View>
                <View style={styles.matchRow}>
                  <RellyText variant="bold" style={styles.matchTeam}>
                    {g.team2Ids.map((id) => playerMap.get(id)?.name ?? "Player").join(" & ")}
                  </RellyText>
                  <View style={[styles.scoreBadge, !t1Won && styles.scoreBadgeWon]}>
                    <RellyText variant="mono" style={styles.scoreBadgeText}>
                      {g.team2Score ?? 0}
                    </RellyText>
                  </View>
                </View>
              </Card>
            );
          })
        )}
      </View>

      {/* BOTTOM SHEET 1: Add Player or Guest */}
      <BottomSheet
        visible={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="ADD PLAYER OR GUEST"
      >
        <View style={styles.tabRow}>
          <Pressable style={styles.flex} onPress={() => setAddTab("find")}>
            <View style={[styles.tabItem, addTab === "find" && styles.tabItemActive]}>
              <RellyText variant="bold" style={styles.filterText}>
                In This Group
              </RellyText>
            </View>
          </Pressable>
          <Pressable style={styles.flex} onPress={() => setAddTab("guest")}>
            <View style={[styles.tabItem, addTab === "guest" && styles.tabItemActive]}>
              <RellyText variant="bold" style={styles.filterText}>
                Add Guest
              </RellyText>
            </View>
          </Pressable>
        </View>

        {addTab === "find" ? (
          uncheckedPlayers.length === 0 ? (
            <RellyText variant="body" style={styles.meta}>
              Everyone on the roster is checked in!
            </RellyText>
          ) : (
            uncheckedPlayers.map((p) => (
              <View key={p.id} style={styles.sheetPlayerRow}>
                <PlayerAvatar name={p.name} color={p.avatarColor ?? null} size={34} />
                <RellyText variant="extrabold" style={styles.flexName}>
                  {p.name}
                </RellyText>
                <Button label="+ Add" size="sm" onPress={() => onAddPlayerToSession(p.id)} />
              </View>
            ))
          )
        ) : (
          <View style={styles.guestForm}>
            <TextField
              label="Guest name"
              value={guestName}
              onChangeText={setGuestName}
              placeholder="Alex Morgan"
            />
            <View style={styles.tabRow}>
              {(["male", "female"] as const).map((g) => (
                <Pressable key={g} style={styles.flex} onPress={() => setGuestGender(g)}>
                  <View style={[styles.tabItem, guestGender === g && styles.tabItemDark]}>
                    <RellyText
                      variant="bold"
                      style={[
                        styles.filterText,
                        guestGender === g && { color: colors.accent },
                      ]}
                    >
                      {g === "male" ? "Male" : "Female"}
                    </RellyText>
                  </View>
                </Pressable>
              ))}
            </View>
            <Button
              label="+ Add Guest"
              size="lg"
              disabled={!guestName.trim()}
              onPress={() => {
                onAddGuest({ name: guestName.trim(), gender: guestGender });
                setGuestName("");
                setAddSheetOpen(false);
              }}
            />
          </View>
        )}
      </BottomSheet>

      {/* BOTTOM SHEET 2: Pick Player for Team Slot */}
      <BottomSheet
        visible={pickerTarget !== null}
        onClose={() => setPickerTarget(null)}
        title={pickerTarget ? `PICK TEAM ${pickerTarget.team} PLAYER` : "PICK PLAYER"}
      >
        {presentPlayers.map((p) => (
          <Pressable
            key={p.id}
            onPress={() =>
              pickerTarget && assignSlot(pickerTarget.team, pickerTarget.slot, p.id)
            }
          >
            <View style={styles.sheetPlayerRow}>
              <PlayerAvatar name={p.name} color={p.avatarColor ?? null} size={34} />
              <RellyText variant="extrabold" style={styles.flexName}>
                {p.name}
              </RellyText>
            </View>
          </Pressable>
        ))}
      </BottomSheet>

      {/* BOTTOM SHEET 3: Open Play Options (`···`) */}
      <BottomSheet
        visible={optionsSheetOpen}
        onClose={() => setOptionsSheetOpen(false)}
        title="OPEN PLAY OPTIONS"
      >
        <Button
          label={keepAwake ? "Keep Screen Awake: ON" : "Keep Screen Awake: OFF"}
          variant="secondary"
          onPress={onToggleKeepAwake}
        />
        <Button
          label="End Session"
          variant="danger"
          loading={endingSession}
          onPress={() => {
            setOptionsSheetOpen(false);
            Alert.alert(
              "End this session?",
              "Players won't be able to log more games. A session can't be reopened after it ends.",
              [
                { text: "Keep playing", style: "cancel" },
                { text: "End session", style: "destructive", onPress: onEndSession },
              ],
            );
          }}
        />
      </BottomSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  topBar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  moreBtn: {
    width: 44,
    height: 44,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  moreText: { fontSize: 18, color: colors.ink },
  headerBlock: { gap: 4 },
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  limeDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.accent,
    borderWidth: 1.5,
    borderColor: colors.ink,
  },
  eyebrow: { fontSize: 12, letterSpacing: 0.6, color: colors.ink },
  title: { fontSize: 32, lineHeight: 34, color: colors.ink },
  card: { gap: 12, borderRadius: 20 },
  cardHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  cardTitle: { fontSize: 20, color: colors.ink },
  chipWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  playerChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.white,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipName: { fontSize: 13, color: colors.ink },
  chipRating: { fontSize: 12, color: colors.mutedStrong },
  clearLink: { fontSize: 13, color: colors.ink, textDecorationLine: "underline" },
  formatRow: { flexDirection: "row", gap: 6 },
  formatPill: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  formatPillActive: { backgroundColor: colors.accent },
  formatText: { fontSize: 13, color: colors.ink },
  teamBlock: {
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.ink,
    padding: 12,
    gap: 10,
  },
  teamHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  teamLabel: { fontSize: 12, letterSpacing: 0.5, color: colors.ink },
  winBtn: {
    backgroundColor: colors.warning,
    borderWidth: 1.5,
    borderColor: colors.ink,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  winBtnActive: { backgroundColor: colors.ink },
  winBtnText: { fontSize: 12, color: colors.ink },
  winBtnTextActive: { color: colors.accent },
  teamBodyRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  slotsCol: { flex: 1, gap: 8 },
  slotPicker: {
    minHeight: 42,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    justifyContent: "center",
  },
  slotText: { fontSize: 14, color: colors.ink },
  scoreInput: {
    width: 64,
    minHeight: 68,
    borderRadius: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    textAlign: "center",
    fontFamily: "JetBrainsMono_700Bold",
    fontSize: Math.max(24, typography.minInputFontSize),
    color: colors.ink,
  },
  gamesSection: { gap: 10 },
  filterWrap: {
    flexDirection: "row",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 10,
    backgroundColor: colors.white,
    padding: 2,
  },
  filterItem: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 7 },
  filterActive: { backgroundColor: colors.accent, borderWidth: 1.5, borderColor: colors.ink },
  filterText: { fontSize: 12, color: colors.ink },
  meta: { fontSize: 13, color: colors.mutedStrong },
  matchCard: { gap: 8, borderRadius: 18, padding: 14 },
  matchMeta: { fontSize: 11, letterSpacing: 0.6, color: colors.mutedStrong },
  matchRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  matchTeam: { flex: 1, fontSize: 14, color: colors.ink },
  scoreBadge: {
    minWidth: 36,
    height: 30,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  scoreBadgeWon: { backgroundColor: "#C6F832" },
  scoreBadgeText: { fontSize: 14, color: colors.ink },
  tabRow: { flexDirection: "row", gap: 8 },
  flex: { flex: 1 },
  tabItem: {
    minHeight: 40,
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  tabItemActive: { backgroundColor: colors.accent },
  tabItemDark: { backgroundColor: colors.ink },
  sheetPlayerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  flexName: { flex: 1, fontSize: 15, color: colors.ink },
  guestForm: { gap: 12 },
});
