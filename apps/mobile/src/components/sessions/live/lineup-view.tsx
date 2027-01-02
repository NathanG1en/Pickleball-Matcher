import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";

import type { RoundProposal } from "@relly/core";
import { getFirstServingTeam } from "@relly/core/rounds/first-serve";
import {
  benchLineupPlayer,
  copyLineup,
  countLineupChanges,
  lineupDiffers,
  lineupErrors,
  moveLineupPlayerToTeam,
  swapLineupPlayers,
  type Lineup,
  type LineupCourt,
} from "@relly/core/rounds/lineup-editing";
import type { PlayCountRow } from "@relly/core/sessions/play-count";
import { buildCourtSynergies, type PairSynergiesMap } from "@relly/core/synergy/lineup";
import { borders, colors, radii, spacing, tones } from "@relly/design-tokens";
import {
  BoltIcon,
  BottomActionBar,
  Button,
  CheckboxRow,
  ChevronDownIcon,
  Dialog,
  LockIcon,
  PencilIcon,
  PressBox,
  RellyText,
} from "@/components/ui";
import { AlertIcon, ShuffleIcon } from "../session-icons";

const VARIETY_OPTIONS = [
  { value: 0, label: "Balanced" },
  { value: 0.5, label: "Varied" },
  { value: 1.0, label: "Wild" },
] as const;

export interface LineupProposalState {
  readonly lineup: Lineup;
  readonly hasModifications: boolean;
  readonly modificationCount: number;
  readonly errors: readonly string[];
  readonly isValid: boolean;
  readonly isUnlocked: boolean;
  readonly selectedPlayerId: string | null;
  readonly unlock: () => void;
  readonly lock: () => void;
  readonly clearSelection: () => void;
  readonly tapPlayer: (playerId: string) => void;
  readonly moveSelectedToTeam: (courtNumber: number, team: 1 | 2) => void;
  readonly benchSelected: () => void;
  readonly reset: () => void;
}

/** Manages tap-to-swap hand edits over a proposed round lineup. */
export function useLineupState({
  proposal,
  savedLineup,
  onPersist,
}: {
  readonly proposal: RoundProposal;
  readonly savedLineup: Lineup | null;
  readonly onPersist: (next: Lineup | null) => void;
}): LineupProposalState {
  const base: Lineup = { courts: proposal.courts, sitting: proposal.sitting };
  const [isUnlocked, setIsUnlocked] = useState(Boolean(savedLineup));
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);

  const lineup = savedLineup ?? copyLineup(proposal.courts, proposal.sitting);
  const hasModifications = lineupDiffers(base, lineup);
  const modificationCount = hasModifications ? countLineupChanges(base, lineup) : 0;
  const errors = lineupErrors(lineup.courts);

  const apply = (next: Lineup) => {
    const changed = lineupDiffers(base, next);
    onPersist(changed ? next : null);
    setSelectedPlayerId(null);
  };

  return {
    lineup,
    hasModifications,
    modificationCount,
    errors,
    isValid: errors.length === 0,
    isUnlocked,
    selectedPlayerId,
    unlock: () => setIsUnlocked(true),
    lock: () => {
      setIsUnlocked(false);
      setSelectedPlayerId(null);
    },
    clearSelection: () => setSelectedPlayerId(null),
    tapPlayer: (playerId) => {
      if (!isUnlocked) return;
      if (!selectedPlayerId) {
        setSelectedPlayerId(playerId);
      } else if (selectedPlayerId === playerId) {
        setSelectedPlayerId(null);
      } else {
        apply(swapLineupPlayers(lineup, selectedPlayerId, playerId));
      }
    },
    moveSelectedToTeam: (courtNumber, team) => {
      if (!isUnlocked || !selectedPlayerId) return;
      apply(moveLineupPlayerToTeam(lineup, selectedPlayerId, courtNumber, team));
    },
    benchSelected: () => {
      if (!isUnlocked || !selectedPlayerId) return;
      apply(benchLineupPlayer(lineup, selectedPlayerId));
    },
    reset: () => {
      onPersist(null);
      setSelectedPlayerId(null);
    },
  };
}

/** Proposed round lineup with variety selector, tap-to-swap manual editing, and sitting pool. */
export function LineupProposalView({
  roundNumber,
  proposal,
  state,
  playerNames,
  playerAccounts,
  pairSynergies,
  viewerPlayerId,
  canManage,
  isPending,
  variety,
  showFirstServer,
  skipManualEditPrompts,
  playCountRows,
  onChangeVariety,
  onAddGame,
  onDismissManualEditPrompts,
}: {
  readonly roundNumber: number;
  readonly proposal: RoundProposal;
  readonly state: LineupProposalState;
  readonly playerNames: Readonly<Record<string, string>>;
  readonly playerAccounts: Readonly<Record<string, string | null>>;
  readonly pairSynergies: PairSynergiesMap;
  readonly viewerPlayerId: string | null;
  readonly canManage: boolean;
  readonly isPending: boolean;
  readonly variety: number;
  readonly showFirstServer: boolean;
  readonly skipManualEditPrompts: boolean;
  readonly playCountRows?: readonly PlayCountRow[];
  readonly onChangeVariety: (variety: number) => void;
  readonly onAddGame: () => void;
  readonly onDismissManualEditPrompts: () => void;
}) {
  const [varietyInfoOpen, setVarietyInfoOpen] = useState(false);
  const [unlockModalOpen, setUnlockModalOpen] = useState(false);
  const [dontAskUnlock, setDontAskUnlock] = useState(false);
  const [playCountsOpen, setPlayCountsOpen] = useState(false);

  const nameFor = (id: string) => playerNames[id] ?? id;
  const roundKey = `proposal_${proposal.seed}`;
  const courtSynergies = buildCourtSynergies(state.lineup.courts, playerAccounts, pairSynergies);
  const viewerCourt = state.lineup.courts.find(
    (c) => c.team1.includes(viewerPlayerId ?? "") || c.team2.includes(viewerPlayerId ?? ""),
  );
  const partnerSynergy = viewerCourt
    ? courtSynergies[viewerCourt.courtNumber]?.[viewerCourt.team1.includes(viewerPlayerId ?? "") ? "team1" : "team2"]
    : null;

  const requestUnlock = () => {
    if (skipManualEditPrompts) {
      state.unlock();
      return;
    }
    setDontAskUnlock(false);
    setUnlockModalOpen(true);
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <RellyText variant="display" style={styles.roundTitle}>ROUND {roundNumber}</RellyText>
        <View style={styles.headerActions}>
          {canManage ? (
            <>
              <PressBox disabled={isPending} onPress={onAddGame} style={styles.headerBtn}>
                <RellyText variant="bold" style={styles.headerBtnText}>+ Add Game</RellyText>
              </PressBox>
              {state.isUnlocked ? (
                <PressBox onPress={state.lock} style={[styles.headerBtn, styles.lockBtn]}>
                  <LockIcon size={14} color={colors.ink} />
                  <RellyText variant="bold" style={styles.headerBtnText}>Lock</RellyText>
                </PressBox>
              ) : (
                <PressBox onPress={requestUnlock} style={styles.headerBtn}>
                  <PencilIcon size={13} color={colors.ink} />
                  <RellyText variant="bold" style={styles.headerBtnText}>Manual Edit</RellyText>
                </PressBox>
              )}
            </>
          ) : (
            <View style={styles.upcomingBadge}>
              <RellyText variant="bold" style={styles.upcomingText}>Upcoming Round</RellyText>
            </View>
          )}
        </View>
      </View>

      {canManage ? (
        <View style={styles.varietyRow}>
          <View style={styles.varietyLabelGroup}>
            <RellyText variant="bold" style={styles.varietyLabel}>VARIETY</RellyText>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="What is Matchmaking Variety?"
              hitSlop={10}
              onPress={() => setVarietyInfoOpen(true)}
            >
              <View style={styles.infoCircle}>
                <RellyText variant="extrabold" style={styles.infoChar}>i</RellyText>
              </View>
            </Pressable>
          </View>
          <View style={styles.varietyBar}>
            {VARIETY_OPTIONS.map((opt) => {
              const active = variety === opt.value;
              return (
                <Pressable
                  key={opt.value}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  disabled={isPending}
                  onPress={() => onChangeVariety(opt.value)}
                >
                  <View style={[styles.varietyOpt, active && styles.varietyOptActive]}>
                    <RellyText variant="bold" style={[styles.varietyOptText, active && styles.varietyOptTextActive]}>
                      {opt.label}
                    </RellyText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : null}

      {state.isUnlocked ? (
        <View style={styles.manualBanner}>
          <View style={styles.manualTop}>
            <View style={styles.manualCopyRow}>
              <BoltIcon size={18} color={colors.ink} />
              <View style={styles.flex}>
                <RellyText variant="display" style={styles.manualTitle}>MANUAL ADJUSTMENTS MODE ACTIVE</RellyText>
                <RellyText variant="bold" style={styles.manualSubtitle}>Tap names to swap players.</RellyText>
              </View>
            </View>
            {state.hasModifications ? (
              <PressBox onPress={state.reset} style={styles.resetBtn}>
                <RellyText variant="bold" style={styles.resetText}>↺ Reset to Algorithm</RellyText>
              </PressBox>
            ) : null}
          </View>
          {state.hasModifications ? (
            <View style={styles.modPill}>
              <AlertIcon size={13} color={colors.ink} />
              <RellyText variant="bold" style={styles.modPillText}>
                {state.modificationCount} manual position {state.modificationCount === 1 ? "change" : "changes"} active
              </RellyText>
            </View>
          ) : null}
        </View>
      ) : null}

      {state.selectedPlayerId ? (
        <View style={styles.selectedBar}>
          <View style={styles.selectedLeft}>
            <RellyText variant="bold" style={styles.selectedLabel}>Selected:</RellyText>
            <View style={styles.selectedChip}>
              <RellyText variant="extrabold" style={styles.selectedName}>{nameFor(state.selectedPlayerId)}</RellyText>
            </View>
          </View>
          <PressBox onPress={state.clearSelection} style={styles.cancelSelectBtn}>
            <RellyText variant="bold" style={styles.resetText}>Cancel</RellyText>
          </PressBox>
        </View>
      ) : null}

      {!state.isValid ? (
        <View style={styles.unbalancedBox} accessibilityRole="alert">
          <View style={styles.unbalancedHead}>
            <AlertIcon size={15} color={colors.ink} />
            <RellyText variant="display" style={styles.unbalancedTitle}>UNBALANCED MATCHUPS DETECTED</RellyText>
          </View>
          {state.errors.map((err, idx) => (
            <RellyText key={idx} variant="bold" style={styles.unbalancedItem}>• {err}</RellyText>
          ))}
        </View>
      ) : null}

      <View style={styles.courtsStack}>
        {state.lineup.courts.map((court) => (
          <LineupCourtCard
            key={court.courtNumber}
            court={court}
            roundKey={roundKey}
            showFirstServer={showFirstServer}
            viewerPlayerId={viewerPlayerId}
            partnerSynergy={partnerSynergy}
            playerAccounts={playerAccounts}
            nameFor={nameFor}
            state={state}
          />
        ))}
      </View>

      <View style={styles.sittingCard}>
        <View style={styles.sittingHeader}>
          <View style={styles.flex}>
            <RellyText variant="display" style={styles.courtTitle}>
              SITTING THIS ROUND ({state.lineup.sitting.length})
            </RellyText>
            <RellyText variant="bold" style={styles.sittingHint}>
              {state.isUnlocked
                ? "Tap a player on a court, then move them here to sit out."
                : "These players are taking a break and will have highest priority next round."}
            </RellyText>
          </View>
          {state.isUnlocked && state.selectedPlayerId && !state.lineup.sitting.includes(state.selectedPlayerId) ? (
            <PressBox onPress={state.benchSelected} style={styles.benchBtn}>
              <RellyText variant="bold" style={styles.benchBtnText}>
                Move {nameFor(state.selectedPlayerId)} to Sitting
              </RellyText>
            </PressBox>
          ) : null}
        </View>
        <View style={styles.chipsWrap}>
          {state.lineup.sitting.map((id) => (
            <PlayerChip key={id} playerId={id} name={nameFor(id)} state={state} />
          ))}
          {state.lineup.sitting.length === 0 ? (
            <RellyText variant="bold" style={styles.emptyNote}>No players sitting this round.</RellyText>
          ) : null}
        </View>

        {playCountRows && playCountRows.length > 0 ? (
          <View style={styles.playCountSection}>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ expanded: playCountsOpen }}
              onPress={() => setPlayCountsOpen((v) => !v)}
            >
              <View style={styles.playCountToggle}>
                <RellyText variant="bold" style={styles.playCountLabel}>Games Played This Session</RellyText>
                <ChevronDownIcon size={14} color={colors.ink} />
              </View>
            </Pressable>
            {playCountsOpen ? (
              <View style={styles.playCountList}>
                {playCountRows.map((row) => (
                  <View key={row.playerId} style={styles.playCountRow}>
                    <RellyText variant="bold" style={[styles.flex, styles.playCountName]}>
                      {nameFor(row.playerId)}{viewerPlayerId === row.playerId ? " (You)" : ""}
                    </RellyText>
                    <RellyText variant="bold" style={styles.playCountNums}>
                      {row.played} played · {row.sat} sat
                    </RellyText>
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      <Dialog visible={varietyInfoOpen} onClose={() => setVarietyInfoOpen(false)} title="Matchmaking Variety">
        <RellyText style={styles.infoLead}>Choose how strictly pairings prioritize balance versus variety.</RellyText>
        <View style={styles.infoCard}>
          <RellyText variant="bold" style={styles.infoTitle}>Balanced (Default)</RellyText>
          <RellyText style={styles.infoDesc}>Tightest rating balance with fewest repeat matchups.</RellyText>
        </View>
        <View style={styles.infoCard}>
          <RellyText variant="bold" style={styles.infoTitle}>Varied (Moderate)</RellyText>
          <RellyText style={styles.infoDesc}>Balanced games that mix up partners more often.</RellyText>
        </View>
        <View style={styles.infoCard}>
          <RellyText variant="bold" style={styles.infoTitle}>Wild (High Variety)</RellyText>
          <RellyText style={styles.infoDesc}>Maximum social variety while keeping sit-outs fair.</RellyText>
        </View>
      </Dialog>

      <Dialog
        visible={unlockModalOpen}
        onClose={() => setUnlockModalOpen(false)}
        title="Edit Lineup Manually?"
        showClose={false}
      >
        <RellyText variant="bold" style={styles.modalBody}>
          This will override the suggested matchups for this round.
        </RellyText>
        <CheckboxRow label="Don't ask me again" checked={dontAskUnlock} onChange={setDontAskUnlock} />
        <View style={styles.modalActions}>
          <Button label="Cancel" variant="secondary" size="sm" onPress={() => setUnlockModalOpen(false)} />
          <Button
            label="Unlock"
            size="sm"
            onPress={() => {
              if (dontAskUnlock) onDismissManualEditPrompts();
              setUnlockModalOpen(false);
              state.unlock();
            }}
          />
        </View>
      </Dialog>
    </View>
  );
}

/** Sticky Reshuffle + Start Round footer bar, with its optional confirmation dialog. */
export function LineupActionBar({
  roundNumber,
  state,
  isPending,
  confirmMatchups,
  skipManualEditPrompts,
  onReshuffle,
  onStart,
  onDismissManualEditPrompts,
}: {
  readonly roundNumber: number;
  readonly state: LineupProposalState;
  readonly isPending: boolean;
  readonly confirmMatchups: boolean;
  readonly skipManualEditPrompts: boolean;
  readonly onReshuffle: () => void;
  readonly onStart: (edited?: Lineup) => void;
  readonly onDismissManualEditPrompts: () => void;
}) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [dontAsk, setDontAsk] = useState(false);

  const launch = () => {
    setConfirmOpen(false);
    onStart(state.hasModifications ? state.lineup : undefined);
  };

  const handleStartPress = () => {
    const askManual = state.hasModifications && !skipManualEditPrompts;
    if (confirmMatchups || askManual) {
      setDontAsk(false);
      setConfirmOpen(true);
    } else {
      launch();
    }
  };

  return (
    <>
      <BottomActionBar>
        <View style={styles.flex}>
          <Button
            label="Reshuffle"
            variant="secondary"
            size="lg"
            disabled={isPending}
            onPress={onReshuffle}
            leftIcon={<ShuffleIcon size={16} color={colors.ink} />}
          />
        </View>
        <View style={styles.flex}>
          <Button
            label="Start Round"
            size="lg"
            loading={isPending}
            disabled={!state.isValid}
            onPress={handleStartPress}
          />
        </View>
      </BottomActionBar>

      <Dialog
        visible={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={state.hasModifications ? "Start Custom Lineup?" : `Start Round ${roundNumber}?`}
        showClose={false}
      >
        <RellyText variant="bold" style={styles.modalBody}>
          {state.hasModifications
            ? `You made ${state.modificationCount} manual ${state.modificationCount === 1 ? "swap" : "swaps"} to the suggested matchups.`
            : `Court assignments and sitting players will lock in for Round ${roundNumber}.`}
        </RellyText>
        {state.hasModifications ? <CheckboxRow label="Don't ask me again" checked={dontAsk} onChange={setDontAsk} /> : null}
        <View style={styles.modalActions}>
          <Button label="Cancel" variant="secondary" size="sm" onPress={() => setConfirmOpen(false)} />
          {state.hasModifications ? (
            <Button
              label="Reset Lineup"
              variant="secondary"
              size="sm"
              onPress={() => {
                state.reset();
                setConfirmOpen(false);
              }}
            />
          ) : null}
          <Button
            label="Confirm & Start"
            size="sm"
            disabled={isPending || !state.isValid}
            onPress={() => {
              if (state.hasModifications && dontAsk) onDismissManualEditPrompts();
              launch();
            }}
          />
        </View>
      </Dialog>
    </>
  );
}

function LineupCourtCard({
  court,
  roundKey,
  showFirstServer,
  viewerPlayerId,
  partnerSynergy,
  playerAccounts,
  nameFor,
  state,
}: {
  readonly court: LineupCourt;
  readonly roundKey: string;
  readonly showFirstServer: boolean;
  readonly viewerPlayerId: string | null;
  readonly partnerSynergy: { readonly score?: number } | null | undefined;
  readonly playerAccounts: Readonly<Record<string, string | null>>;
  readonly nameFor: (id: string) => string;
  readonly state: LineupProposalState;
}) {
  const total = court.team1.length + court.team2.length;
  const isSingles = court.team1.length === 1 && court.team2.length === 1;
  const isUnbalanced = total > 0 && !isSingles && total !== 4 && total !== 3;
  const isEmpty = total === 0;
  const firstServe =
    showFirstServer && court.team1.length > 0 && court.team2.length > 0
      ? getFirstServingTeam(`${roundKey}:${court.courtNumber}`)
      : null;
  const soloLabels = court.team1.length <= 1 && court.team2.length <= 1;

  return (
    <View style={[styles.courtCard, isUnbalanced && styles.courtUnbalanced]}>
      <View style={styles.courtHeader}>
        <RellyText variant="display" style={styles.courtTitle}>COURT {court.courtNumber}</RellyText>
        {isUnbalanced || isEmpty ? (
          <View style={[styles.courtBadge, isUnbalanced ? styles.badgeDanger : styles.badgeMuted]}>
            <RellyText variant="bold" style={styles.badgeText}>
              {isUnbalanced ? `Unbalanced (${court.team1.length} vs ${court.team2.length})` : "Inactive Court"}
            </RellyText>
          </View>
        ) : null}
      </View>

      <TeamZone
        courtNumber={court.courtNumber}
        team={1}
        label={soloLabels ? "PLAYER 1" : "TEAM 1"}
        players={court.team1}
        servesFirst={firstServe === 1}
        viewerPlayerId={viewerPlayerId}
        partnerSynergy={partnerSynergy}
        playerAccounts={playerAccounts}
        nameFor={nameFor}
        state={state}
      />
      <RellyText variant="bold" style={styles.vsText}>VS</RellyText>
      <TeamZone
        courtNumber={court.courtNumber}
        team={2}
        label={soloLabels ? "PLAYER 2" : "TEAM 2"}
        players={court.team2}
        servesFirst={firstServe === 2}
        viewerPlayerId={viewerPlayerId}
        partnerSynergy={partnerSynergy}
        playerAccounts={playerAccounts}
        nameFor={nameFor}
        state={state}
      />
    </View>
  );
}

function TeamZone({
  courtNumber,
  team,
  label,
  players,
  servesFirst,
  viewerPlayerId,
  partnerSynergy,
  playerAccounts,
  nameFor,
  state,
}: {
  readonly courtNumber: number;
  readonly team: 1 | 2;
  readonly label: string;
  readonly players: readonly string[];
  readonly servesFirst: boolean;
  readonly viewerPlayerId: string | null;
  readonly partnerSynergy: { readonly score?: number } | null | undefined;
  readonly playerAccounts: Readonly<Record<string, string | null>>;
  readonly nameFor: (id: string) => string;
  readonly state: LineupProposalState;
}) {
  const showSynergy = Boolean(viewerPlayerId && players.includes(viewerPlayerId) && players.length === 2);
  const partnerId = showSynergy ? players.find((id) => id !== viewerPlayerId) : null;
  const isGuestPartner = partnerId ? playerAccounts[partnerId] === null : false;

  return (
    <View style={[styles.teamZone, team === 1 ? styles.team1Bg : styles.team2Bg, servesFirst && styles.servingBorder]}>
      <View style={styles.teamHeader}>
        <RellyText variant="bold" style={styles.teamLabel}>{label}</RellyText>
        {servesFirst ? (
          <View style={styles.servePill}>
            <RellyText variant="bold" style={styles.serveText}>Serves first</RellyText>
          </View>
        ) : null}
        {showSynergy ? (
          partnerSynergy && partnerSynergy.score !== undefined ? (
            <View style={styles.synergyPill}>
              <BoltIcon size={11} color={colors.ink} />
              <RellyText variant="bold" style={styles.synergyText}>
                {partnerSynergy.score > 0 ? `+${partnerSynergy.score}%` : `${partnerSynergy.score}%`} Synergy
              </RellyText>
            </View>
          ) : isGuestPartner ? (
            <View style={styles.guestPill}>
              <RellyText variant="bold" style={styles.guestText}>Guest Partner</RellyText>
            </View>
          ) : (
            <View style={styles.newDuoPill}>
              <RellyText variant="bold" style={styles.newDuoText}>New Duo</RellyText>
            </View>
          )
        ) : null}
      </View>

      <View style={styles.chipsWrap}>
        {players.map((id) => (
          <PlayerChip key={id} playerId={id} name={nameFor(id)} state={state} />
        ))}
        {state.isUnlocked && players.length < 2 && state.selectedPlayerId ? (
          <PressBox offset={1} onPress={() => state.moveSelectedToTeam(courtNumber, team)} style={styles.addSlot}>
            <RellyText variant="bold" style={styles.addSlotText}>+ Move here</RellyText>
          </PressBox>
        ) : null}
        {players.length === 0 ? (
          <RellyText variant="bold" style={styles.emptyNote}>Empty team slot</RellyText>
        ) : null}
      </View>
    </View>
  );
}

function PlayerChip({
  playerId,
  name,
  state,
}: {
  readonly playerId: string;
  readonly name: string;
  readonly state: LineupProposalState;
}) {
  const isSelected = state.selectedPlayerId === playerId;
  if (!state.isUnlocked) {
    return (
      <View style={styles.staticChip}>
        <RellyText variant="bold" style={styles.chipText}>{name}</RellyText>
      </View>
    );
  }
  return (
    <PressBox
      offset={isSelected ? 0 : 2}
      onPress={() => state.tapPlayer(playerId)}
      style={[styles.editChip, isSelected && styles.editChipSelected]}
    >
      <RellyText variant="extrabold" style={styles.chipText}>{name}</RellyText>
    </PressBox>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  container: { gap: spacing.lg },
  headerRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  roundTitle: { fontSize: 28, lineHeight: 32, color: colors.ink },
  headerActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  headerBtn: { minHeight: 40, gap: 6, paddingHorizontal: 12 },
  lockBtn: { backgroundColor: colors.accent },
  headerBtnText: { fontSize: 12, color: colors.ink },
  upcomingBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: colors.warning,
  },
  upcomingText: { fontSize: 12, color: colors.ink },
  varietyRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  varietyLabelGroup: { flexDirection: "row", alignItems: "center", gap: 6 },
  varietyLabel: { fontSize: 12, letterSpacing: 0.4, color: tones.neutral700 },
  infoCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  infoChar: { fontSize: 11, lineHeight: 13, color: colors.ink },
  varietyBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
    padding: 2,
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
  },
  varietyOpt: { minHeight: 34, justifyContent: "center", paddingHorizontal: 12, borderRadius: 8 },
  varietyOptActive: { backgroundColor: colors.ink },
  varietyOptText: { fontSize: 12, color: tones.neutral700 },
  varietyOptTextActive: { color: colors.accent },
  manualBanner: {
    padding: spacing.lg,
    backgroundColor: tones.amber100,
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    borderRadius: radii.card,
    gap: spacing.sm,
  },
  manualTop: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  manualCopyRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, flex: 1, minWidth: 180 },
  manualTitle: { fontSize: 15, color: colors.ink },
  manualSubtitle: { fontSize: 12, color: tones.neutral800 },
  resetBtn: { minHeight: 36, paddingHorizontal: 10 },
  resetText: { fontSize: 13, color: colors.ink },
  modPill: {
    alignSelf: "flex-start",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: tones.amber300,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  modPillText: { fontSize: 12, color: colors.ink },
  selectedBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    padding: 12,
    backgroundColor: colors.accent,
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    borderRadius: radii.card,
  },
  selectedLeft: { flexDirection: "row", alignItems: "center", gap: 8, flex: 1 },
  selectedLabel: { fontSize: 14, color: colors.ink },
  selectedChip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    backgroundColor: colors.white,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 8,
  },
  selectedName: { fontSize: 13, color: colors.ink },
  cancelSelectBtn: { minHeight: 36, paddingHorizontal: 10 },
  unbalancedBox: {
    padding: spacing.lg,
    backgroundColor: colors.danger,
    borderWidth: borders.heavy,
    borderColor: colors.ink,
    borderRadius: radii.card,
    gap: 4,
  },
  unbalancedHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  unbalancedTitle: { fontSize: 15, color: colors.ink },
  unbalancedItem: { fontSize: 12, color: colors.ink },
  courtsStack: { gap: spacing.lg },
  courtCard: {
    backgroundColor: colors.surface,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: 10,
  },
  courtUnbalanced: { borderColor: colors.danger, borderWidth: borders.heavy },
  courtHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  courtTitle: { fontSize: 22, lineHeight: 26, color: colors.ink },
  courtBadge: { paddingHorizontal: 8, paddingVertical: 2, borderRadius: 8, borderWidth: 1.5, borderColor: colors.ink },
  badgeDanger: { backgroundColor: colors.danger },
  badgeMuted: { backgroundColor: tones.neutral200 },
  badgeText: { fontSize: 11, color: colors.ink },
  teamZone: { padding: 12, borderRadius: radii.control, gap: 8 },
  team1Bg: { backgroundColor: colors.team1 },
  team2Bg: { backgroundColor: colors.team2 },
  servingBorder: { borderWidth: 1, borderColor: colors.ink },
  teamHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 },
  teamLabel: { fontSize: 11, letterSpacing: 0.4, color: tones.neutral700 },
  servePill: {
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: tones.neutral400,
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  serveText: { fontSize: 11, color: colors.ink },
  synergyPill: {
    marginLeft: "auto",
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: tones.emerald100,
  },
  synergyText: { fontSize: 11, color: tones.emerald900 },
  guestPill: {
    marginLeft: "auto",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: tones.amber300,
    backgroundColor: tones.amber50,
  },
  guestText: { fontSize: 11, color: tones.amber800 },
  newDuoPill: {
    marginLeft: "auto",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: tones.neutral300,
    backgroundColor: colors.white,
  },
  newDuoText: { fontSize: 11, color: colors.mutedStrong },
  vsText: { textAlign: "center", fontSize: 11, letterSpacing: 1.5, color: colors.muted },
  chipsWrap: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  staticChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  editChip: { minHeight: 38, paddingHorizontal: 12, borderRadius: 10 },
  editChipSelected: { backgroundColor: colors.accent },
  chipText: { fontSize: 14, color: colors.ink },
  addSlot: { minHeight: 36, paddingHorizontal: 10, borderStyle: "dashed", backgroundColor: colors.surface },
  addSlotText: { fontSize: 12, color: colors.ink },
  emptyNote: { fontSize: 12, fontStyle: "italic", color: colors.mutedStrong },
  sittingCard: {
    backgroundColor: colors.surface,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.card,
    padding: spacing.lg,
    gap: spacing.md,
  },
  sittingHeader: { gap: spacing.sm, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: colors.divider },
  sittingHint: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  benchBtn: { minHeight: 40, paddingHorizontal: 12, backgroundColor: colors.team2, alignSelf: "flex-start" },
  benchBtnText: { fontSize: 13, color: colors.ink },
  playCountSection: { borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 10, gap: 8 },
  playCountToggle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  playCountLabel: { fontSize: 13, color: colors.ink },
  playCountList: { gap: 4 },
  playCountRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingVertical: 3 },
  playCountName: { fontSize: 12, color: colors.ink },
  playCountNums: { fontSize: 12, color: colors.mutedStrong },
  infoLead: { fontSize: 14, lineHeight: 20, color: tones.neutral700 },
  infoCard: {
    padding: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: tones.neutral50,
    gap: 4,
  },
  infoTitle: { fontSize: 13, color: colors.ink },
  infoDesc: { fontSize: 12, lineHeight: 16, color: tones.neutral700 },
  modalBody: { fontSize: 14, lineHeight: 20, color: tones.neutral700 },
  modalActions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "flex-end", gap: spacing.sm },
});
