import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";

import {
  duprToElo,
  formatDupr,
  isPromptDismissed,
  type PartnerRequestRecord,
  type PlayerRecord,
  type UiPreferencesPatch,
} from "@relly/core";
import type { StayTogetherPair } from "@relly/core/matchmaking/types";
import { sortPlayersWithPinned } from "@relly/core/players/sort-pinned";
import { maxCourtsFor } from "@relly/core/sessions/court-config";
import { borders, colors, radii, spacing, tones } from "@relly/design-tokens";
import {
  Button,
  DialogCloseButton,
  DialogFrame,
  PlayerAvatar,
  PressBox,
  RellyText,
  SelectMenu,
  ToggleRow,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { presentPlayerIds, type LiveSnapshot } from "@/lib/live-session";
import { AddPlayerSheet } from "../add-player-sheet";
import { CourtPresets, CourtSetupEditor } from "../court-parts";
import { NoPlayerMatch, PlayerSearchRow } from "../player-search-row";
import { GearIcon } from "../session-icons";
import { StayTogetherEditor } from "../stay-together-editor";
import type { SessionSettings, SettingsTab } from "./use-session-settings";
import { errorMessage, type SessionWrites } from "./use-session-writes";

const ORGANIZER_TABS: readonly { readonly id: SettingsTab; readonly label: string }[] = [
  { id: "attendance", label: "Attendance" },
  { id: "courts", label: "Courts" },
  { id: "partners", label: "Partners" },
  { id: "prefs", label: "Prefs" },
];

const PLAYER_TABS: readonly { readonly id: SettingsTab; readonly label: string }[] = [
  { id: "attendance", label: "Attendance" },
  { id: "partners", label: "Partners" },
];

/** Session settings dialog with Attendance, Courts, Partners, and Prefs tabs. */
export function SessionSettingsSheet({
  snapshot,
  settings,
  writes,
  onSavePreferences,
}: {
  readonly snapshot: LiveSnapshot;
  readonly settings: SessionSettings;
  readonly writes: SessionWrites;
  readonly onSavePreferences: (patch: UiPreferencesPatch) => void;
}) {
  const { api } = useAuth();
  const { session, players, attendance, viewer, partnerRequests } = snapshot;
  const { groupId, id: sessionId } = session;
  const canManage = viewer.canOrganize;
  const tabs = canManage ? ORGANIZER_TABS : PLAYER_TABS;
  const [search, setSearch] = useState("");
  const [addSheetOpen, setAddSheetOpen] = useState(false);

  const activePlayers = useMemo(() => players.filter((p) => p.active), [players]);
  const pinnedIds = useMemo(() => new Set(activePlayers.filter((p) => p.pinned).map((p) => p.id)), [activePlayers]);
  const displayed = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortPlayersWithPinned(activePlayers, pinnedIds).filter((p) => p.name.toLowerCase().includes(q));
  }, [activePlayers, pinnedIds, search]);

  const isPresent = (playerId: string) => attendance.some((a) => a.playerId === playerId && a.leftRound === null);
  const presentPlayers = displayed.filter((p) => isPresent(p.id));
  const absentPlayers = displayed.filter((p) => !isPresent(p.id));
  const sittingCount = Math.max(0, settings.presentCount - settings.capacity);
  const isOver = settings.overBy > 0;

  const togglePin = (player: PlayerRecord) => {
    if (!canManage) return;
    void writes.run(
      () => api.groups.updatePlayer(groupId, player.id, { pinned: !player.pinned }),
      "Couldn't update pin.",
    );
  };

  const savePairs = (pairs: readonly StayTogetherPair[]) => {
    void writes.run(
      () => api.sessions.updateStayTogether(groupId, sessionId, { sessionVersion: session.version, pairs }),
      "Failed to save stay-together pairs.",
    );
  };

  const markAddedPresent = async (playerId: string) => {
    await api.sessions.changeAttendance(groupId, sessionId, { playerId, present: true });
    await writes.refresh();
    settings.notePlayerAdded();
  };

  const eligibleIds = presentPlayerIds(snapshot);
  const uiPrefs = viewer.uiPreferences;
  const skipManualEditPrompts = isPromptDismissed(uiPrefs, "manual_edit");

  return (
    <>
      <DialogFrame
        visible={settings.isOpen}
        onClose={settings.close}
        dismissable={!writes.isPending}
        style={styles.frame}
      >
        <View style={styles.header}>
          <View style={styles.titleRow}>
            <View style={styles.titleLeft}>
              <GearIcon size={20} color={colors.ink} />
              <RellyText variant="display" style={styles.title}>SESSION SETTINGS</RellyText>
            </View>
            <DialogCloseButton onPress={settings.close} />
          </View>

          <View style={styles.tabBar} accessibilityRole="tablist">
            {tabs.map((item) => {
              const active = settings.tab === item.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => settings.setTab(item.id)}
                  style={styles.tabPress}
                >
                  <View style={[styles.tab, active && styles.tabActive]}>
                    <RellyText variant={active ? "extrabold" : "bold"} style={[styles.tabText, active && styles.tabTextActive]}>
                      {item.label}
                    </RellyText>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>

        {settings.tab === "courts" && canManage ? (
          <View style={[styles.capacityBar, isOver ? styles.capacityOver : styles.capacityOk]}>
            <RellyText variant="bold" style={[styles.capacityText, isOver && styles.capacityOverText]}>
              {isOver
                ? `⚠ ${settings.capacity} court spots vs. ${settings.presentCount} present — ${settings.overBy} over`
                : sittingCount > 0
                  ? `✓ ${settings.capacity} court spots · ${sittingCount} rotating`
                  : `✓ ${settings.capacity} court spots · everyone plays`}
            </RellyText>
          </View>
        ) : null}

        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          {settings.tab === "attendance" ? (
            <View style={styles.tabStack}>
              <PlayerSearchRow
                value={search}
                onChange={setSearch}
                placeholder="Search attendance by name..."
                onAdd={canManage ? () => setAddSheetOpen(true) : undefined}
              />

              {displayed.length === 0 ? (
                <NoPlayerMatch
                  query={search}
                  onSearchOutside={canManage ? () => setAddSheetOpen(true) : undefined}
                  onClear={() => setSearch("")}
                />
              ) : (
                <>
                  {settings.showPresets && canManage ? (
                    <QuickPresetsSection
                      settings={settings}
                      disabled={writes.isPending}
                      dismissable={!isOver}
                    />
                  ) : null}

                  <AttendanceGroup
                    title={`PRESENT (${presentPlayers.length})`}
                    hint="Active in matchmaking"
                    empty="No players currently marked present."
                    players={presentPlayers}
                    attendance={attendance}
                    canManage={canManage}
                    disabled={writes.isPending}
                    muted={false}
                    onTogglePresent={settings.setPresent}
                    onTogglePin={togglePin}
                  />

                  <AttendanceGroup
                    title={`NOT HERE / LEFT (${absentPlayers.length})`}
                    hint="Sitting out"
                    empty="All players are currently present."
                    players={absentPlayers}
                    attendance={attendance}
                    canManage={canManage}
                    disabled={writes.isPending}
                    muted
                    onTogglePresent={settings.setPresent}
                    onTogglePin={togglePin}
                  />
                </>
              )}
            </View>
          ) : null}

          {settings.tab === "courts" && canManage ? (
            <View style={styles.tabStack}>
              {settings.choices.length > 0 ? (
                <QuickPresetsSection settings={settings} disabled={writes.isPending} dismissable={false} />
              ) : null}
              <CourtSetupEditor
                setup={settings.setup}
                canRemove={settings.setup.courts > 1}
                canAdd={settings.setup.courts < maxCourtsFor(settings.presentCount)}
                disabled={writes.isPending}
                onRemove={settings.removeCourt}
                onAdd={settings.addCourt}
                onResize={settings.resizeCourt}
              />
            </View>
          ) : null}

          {settings.tab === "partners" ? (
            <View style={styles.tabStack}>
              <StayTogetherEditor
                players={activePlayers}
                pairs={session.stayTogetherPairs ?? []}
                eligibleIds={eligibleIds}
                onChange={canManage && session.status === "active" ? savePairs : undefined}
                disabled={writes.isPending}
                flat
              />
              <PartnerRequestsPanel
                snapshot={snapshot}
                initialRequests={partnerRequests}
                presentIds={eligibleIds}
                disabled={writes.isPending}
                writes={writes}
              />
            </View>
          ) : null}

          {settings.tab === "prefs" && canManage ? (
            <View style={styles.prefsList}>
              <ToggleRow
                title="Matchup Confirmation"
                description="Ask for confirmation before starting rounds."
                value={uiPrefs.confirmMatchups}
                onChange={(enabled) => onSavePreferences({ confirmMatchups: enabled })}
              />
              <View style={styles.rule} />
              <ToggleRow
                title="First Server Indicator"
                description="Highlight which team serves first on matchups."
                value={uiPrefs.showFirstServer}
                onChange={(enabled) => onSavePreferences({ showFirstServer: enabled })}
              />
              <View style={styles.rule} />
              <ToggleRow
                title="Manual Edit Prompts"
                description="Ask before unlocking Manual Edit or custom lineups."
                value={!skipManualEditPrompts}
                onChange={(ask) =>
                  onSavePreferences(ask ? { restorePrompt: "manual_edit" } : { dismissPrompt: "manual_edit" })
                }
              />
            </View>
          ) : null}
        </ScrollView>

        <View style={styles.footer}>
          <RellyText variant="bold" style={styles.footerText}>
            {settings.presentCount} present · {settings.setup.courts} {settings.setup.courts === 1 ? "court" : "courts"}
          </RellyText>
          <Button
            label={writes.isPending ? "Saving..." : "Done"}
            size="sm"
            disabled={canManage && settings.tab === "courts" && (writes.isPending || isOver)}
            onPress={settings.close}
          />
        </View>
      </DialogFrame>

      <AddPlayerSheet
        visible={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        groupId={groupId}
        initialSearch={search.trim()}
        add={{
          account: async (accountId) => {
            const { player } = await api.groups.addAccount(groupId, accountId);
            await markAddedPresent(player.id);
          },
          sharedGuest: async (guestAccountId) => {
            const { player } = await api.groups.addSharedGuest(groupId, guestAccountId);
            await markAddedPresent(player.id);
          },
          guest: async ({ name, gender, rating }) => {
            await api.sessions.addGuest(groupId, sessionId, {
              guestName: name,
              gender,
              initialRating: duprToElo(rating),
            });
            await writes.refresh();
            settings.notePlayerAdded();
          },
        }}
      />
    </>
  );
}

function QuickPresetsSection({
  settings,
  disabled,
  dismissable,
}: {
  readonly settings: SessionSettings;
  readonly disabled: boolean;
  readonly dismissable: boolean;
}) {
  return (
    <View style={styles.presetsBlock}>
      <View style={styles.presetsHead}>
        <RellyText variant="display" style={styles.sectionTitle}>
          QUICK PRESETS ({settings.presentCount} PRESENT)
        </RellyText>
        {dismissable ? (
          <Pressable accessibilityRole="button" accessibilityLabel="Dismiss court recommendation" hitSlop={8} onPress={settings.hidePresets}>
            <RellyText variant="extrabold" style={styles.dismissX}>✕</RellyText>
          </Pressable>
        ) : null}
      </View>
      <CourtPresets
        choices={settings.choices}
        presentCount={settings.presentCount}
        courtCount={settings.setup.courts}
        disabled={disabled}
        isCurrent={settings.isChoiceCurrent}
        onChoose={(choice) => void settings.applyCourts({ courts: choice.courtCount, sizes: [...choice.courts] })}
      />
    </View>
  );
}

function AttendanceGroup({
  title,
  hint,
  empty,
  players,
  attendance,
  canManage,
  disabled,
  muted,
  onTogglePresent,
  onTogglePin,
}: {
  readonly title: string;
  readonly hint: string;
  readonly empty: string;
  readonly players: readonly PlayerRecord[];
  readonly attendance: LiveSnapshot["attendance"];
  readonly canManage: boolean;
  readonly disabled: boolean;
  readonly muted: boolean;
  readonly onTogglePresent: (playerId: string, present: boolean) => void;
  readonly onTogglePin: (player: PlayerRecord) => void;
}) {
  return (
    <View style={styles.sectionBlock}>
      <View style={styles.sectionHeader}>
        <RellyText variant="display" style={[styles.sectionTitle, muted && styles.sectionTitleMuted]}>
          {title}
        </RellyText>
        <RellyText style={styles.sectionHint}>{hint}</RellyText>
      </View>
      {players.length === 0 ? (
        <RellyText variant="bold" style={styles.emptyItalic}>{empty}</RellyText>
      ) : (
        players.map((player, idx) => {
          const rec = attendance.find((a) => a.playerId === player.id);
          const present = rec ? rec.leftRound === null : false;
          return (
            <View key={player.id} style={[styles.attRow, idx > 0 && styles.attRowRule]}>
              <View style={styles.attLeft}>
                {canManage ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={player.pinned ? `Unpin ${player.name}` : `Pin ${player.name} to top`}
                    onPress={() => onTogglePin(player)}
                  >
                    <PlayerAvatar
                      name={player.name}
                      color={player.avatarColor}
                      avatarIcon={player.avatarIcon}
                      size={32}
                      isPinned={Boolean(player.pinned)}
                    />
                  </Pressable>
                ) : (
                  <PlayerAvatar
                    name={player.name}
                    color={player.avatarColor}
                    avatarIcon={player.avatarIcon}
                    size={32}
                  />
                )}
                <View style={styles.attNameRow}>
                  <RellyText variant="bold" style={[styles.attName, muted && styles.attNameMuted]} numberOfLines={1}>
                    {player.name}
                  </RellyText>
                  <RellyText style={styles.attDupr} numberOfLines={1}>· {formatDupr(player.rating)}</RellyText>
                </View>
              </View>

              {canManage ? (
                <View style={styles.togglePill}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: present }}
                    disabled={disabled}
                    onPress={() => !present && onTogglePresent(player.id, true)}
                  >
                    <View style={[styles.togglePart, present && styles.togglePresentOn]}>
                      <RellyText variant="bold" style={[styles.toggleText, present && styles.toggleTextOn]}>
                        Present
                      </RellyText>
                    </View>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ selected: !present }}
                    disabled={disabled}
                    onPress={() => present && onTogglePresent(player.id, false)}
                  >
                    <View style={[styles.togglePart, !present && styles.toggleLeftOn]}>
                      <RellyText variant="bold" style={[styles.toggleText, !present && styles.toggleTextOn]}>
                        {rec ? "Left" : "Not here"}
                      </RellyText>
                    </View>
                  </Pressable>
                </View>
              ) : (
                <View style={[styles.statusBadge, present ? styles.statusPresent : styles.statusAbsent]}>
                  <RellyText variant="bold" style={styles.statusText}>
                    {present ? "Present" : rec ? "Left" : "Not here"}
                  </RellyText>
                </View>
              )}
            </View>
          );
        })
      )}
    </View>
  );
}

const REQUEST_STATUS: Record<PartnerRequestRecord["status"], string> = {
  pending: "Pending",
  approved: "Approved",
  declined: "Declined",
  cancelled: "Cancelled",
};

function PartnerRequestsPanel({
  snapshot,
  initialRequests,
  presentIds,
  disabled,
  writes,
}: {
  readonly snapshot: LiveSnapshot;
  readonly initialRequests: readonly PartnerRequestRecord[];
  readonly presentIds: readonly string[];
  readonly disabled: boolean;
  readonly writes: SessionWrites;
}) {
  const { api } = useAuth();
  const { session, players, viewer } = snapshot;
  const { groupId, id: sessionId } = session;
  const [partnerId, setPartnerId] = useState("");
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const names = new Map(players.map((p) => [p.id, p.name]));
  const paired = new Set((session.stayTogetherPairs ?? []).flat());
  const ownPending = initialRequests.find(
    (r) => r.status === "pending" && r.requesterPlayerId === viewer.playerId,
  );
  const available = players
    .filter((p) => p.active && p.id !== viewer.playerId && presentIds.includes(p.id) && !paired.has(p.id))
    .sort((a, b) => a.name.localeCompare(b.name));
  const pending = initialRequests.filter((r) => r.status === "pending");
  const displayed = [...pending, ...initialRequests.filter((r) => r.status !== "pending").slice(0, 5)];
  const canRequest =
    session.status === "active" &&
    !viewer.canOrganize &&
    Boolean(viewer.playerId) &&
    presentIds.includes(viewer.playerId ?? "") &&
    !paired.has(viewer.playerId ?? "") &&
    !ownPending;

  const runReq = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setLocalError(null);
    try {
      await work();
      await writes.refresh();
    } catch (failure) {
      setLocalError(errorMessage(failure, "Unable to update requests. Please try again."));
    } finally {
      setBusy(false);
    }
  };

  const locked = disabled || busy;

  return (
    <View style={styles.partnerSection}>
      <View style={styles.partnerHead}>
        <View style={styles.partnerTitleRow}>
          <RellyText variant="display" style={styles.sectionTitle}>PARTNER REQUESTS</RellyText>
          {viewer.canOrganize ? (
            <RellyText style={styles.sectionHint}>{pending.length} pending</RellyText>
          ) : null}
        </View>
        <PressBox disabled={locked} onPress={() => void runReq(() => api.sessions.partnerRequests(groupId, sessionId))} style={styles.smallBtn}>
          <RellyText variant="bold" style={styles.smallBtnText}>Refresh</RellyText>
        </PressBox>
      </View>

      <RellyText style={styles.partnerDesc}>
        {viewer.canOrganize
          ? "Approve a pair for future rounds. Approving also declines competing requests involving either player."
          : "Ask an organizer to keep you with a friend for this session. Your friend does not need to confirm."}
      </RellyText>

      {canRequest ? (
        <View style={styles.requestForm}>
          <SelectMenu
            label="Requested partner"
            placeholder="Choose your friend"
            options={available.map((p) => ({ value: p.id, label: p.name }))}
            value={partnerId}
            disabled={locked}
            onChange={setPartnerId}
          />
          <PressBox
            disabled={locked || !available.some((p) => p.id === partnerId)}
            onPress={() => {
              if (!partnerId) return;
              void runReq(async () => {
                await api.sessions.requestPartner(groupId, sessionId, partnerId);
                setPartnerId("");
              });
            }}
            style={styles.requestBtn}
          >
            <RellyText variant="extrabold" style={styles.smallBtnText}>Request Stay Together</RellyText>
          </PressBox>
          {available.length === 0 ? (
            <RellyText style={styles.partnerDesc}>No unpaired friends are currently attending.</RellyText>
          ) : null}
        </View>
      ) : null}

      {!viewer.canOrganize && session.status === "active" && viewer.playerId && paired.has(viewer.playerId) ? (
        <RellyText variant="bold" style={styles.partnerNote}>Already paired. Ask an organizer to change.</RellyText>
      ) : null}
      {localError ? (
        <RellyText variant="bold" accessibilityRole="alert" style={styles.errorText}>{localError}</RellyText>
      ) : null}

      {displayed.length === 0 ? (
        <View style={styles.emptyBox}>
          <RellyText style={styles.sectionHint}>No partner requests yet.</RellyText>
        </View>
      ) : (
        <View style={styles.reqList}>
          {displayed.map((req) => {
            const requester = names.get(req.requesterPlayerId) ?? "Former player";
            const partner = names.get(req.partnerPlayerId) ?? "Former player";
            return (
              <View key={req.id} style={styles.reqCard}>
                <RellyText variant="bold" style={styles.reqNames}>{requester} → {partner}</RellyText>
                <RellyText variant="extrabold" style={styles.reqStatus}>{REQUEST_STATUS[req.status]}</RellyText>
                {session.status === "active" && req.status === "pending" ? (
                  <View style={styles.reqActions}>
                    {viewer.canOrganize ? (
                      <>
                        <PressBox
                          disabled={locked}
                          onPress={() => void runReq(() => api.sessions.decidePartnerRequest(groupId, sessionId, req.id, "approved"))}
                          style={[styles.smallBtn, styles.approveBtn]}
                        >
                          <RellyText variant="bold" style={styles.smallBtnText}>Approve</RellyText>
                        </PressBox>
                        <PressBox
                          disabled={locked}
                          onPress={() => void runReq(() => api.sessions.decidePartnerRequest(groupId, sessionId, req.id, "declined"))}
                          style={styles.smallBtn}
                        >
                          <RellyText variant="bold" style={styles.smallBtnText}>Decline</RellyText>
                        </PressBox>
                      </>
                    ) : null}
                    {req.requesterPlayerId === viewer.playerId ? (
                      <PressBox
                        disabled={locked}
                        onPress={() => void runReq(() => api.sessions.cancelPartnerRequest(groupId, sessionId, req.id))}
                        style={styles.smallBtn}
                      >
                        <RellyText variant="bold" style={styles.smallBtnText}>Cancel request</RellyText>
                      </PressBox>
                    ) : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: { maxHeight: "88%" },
  header: { paddingTop: 18, paddingHorizontal: 18, backgroundColor: colors.surface },
  titleRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingBottom: 12 },
  titleLeft: { flexDirection: "row", alignItems: "center", gap: 8 },
  title: { fontSize: 22, lineHeight: 26, color: colors.ink },
  tabBar: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    marginHorizontal: -18,
    paddingHorizontal: 8,
  },
  tabPress: { flex: 1 },
  tab: {
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
    marginBottom: -1,
  },
  tabActive: { borderBottomColor: colors.ink },
  tabText: { fontSize: 13, color: colors.muted },
  tabTextActive: { color: colors.ink },
  capacityBar: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  capacityOk: { backgroundColor: tones.accentTint, borderBottomColor: colors.divider },
  capacityOver: { backgroundColor: tones.rose50, borderBottomColor: tones.rose200 },
  capacityText: { fontSize: 12, color: colors.ink },
  capacityOverText: { color: tones.rose900 },
  body: { padding: 18, gap: spacing.lg },
  tabStack: { gap: spacing.lg },
  presetsBlock: { gap: spacing.sm, paddingBottom: spacing.md, borderBottomWidth: 1, borderBottomColor: colors.divider },
  presetsHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  dismissX: { fontSize: 14, color: colors.mutedStrong, padding: 4 },
  sectionBlock: { gap: 4 },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  sectionTitle: { fontSize: 16, lineHeight: 22, color: colors.ink },
  sectionTitleMuted: { color: tones.neutral700 },
  sectionHint: { fontSize: 12, color: colors.muted },
  emptyItalic: { fontSize: 12, fontStyle: "italic", color: colors.mutedStrong, paddingVertical: 8 },
  attRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    minHeight: 48,
    paddingVertical: 6,
  },
  attRowRule: { borderTopWidth: 1, borderTopColor: colors.divider },
  attLeft: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "center", gap: 10 },
  attNameRow: { flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 5 },
  attName: { fontSize: 14, color: colors.ink, flexShrink: 1 },
  attNameMuted: { color: colors.mutedStrong },
  attDupr: { fontSize: 12, color: colors.muted, flexShrink: 0 },
  togglePill: {
    flexDirection: "row",
    alignItems: "center",
    padding: 2,
    borderRadius: 8,
    borderWidth: 1.5,
    borderColor: colors.ink,
    backgroundColor: tones.neutral100,
  },
  togglePart: { paddingHorizontal: 8, paddingVertical: 4, borderRadius: 6, borderWidth: 1, borderColor: "transparent" },
  togglePresentOn: { backgroundColor: colors.accent, borderColor: colors.ink },
  toggleLeftOn: { backgroundColor: tones.neutral300, borderColor: colors.ink },
  toggleText: { fontSize: 11, color: colors.mutedStrong },
  toggleTextOn: { color: colors.ink },
  statusBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, borderColor: colors.ink },
  statusPresent: { backgroundColor: tones.emerald100 },
  statusAbsent: { backgroundColor: tones.neutral200 },
  statusText: { fontSize: 11, color: colors.ink },
  partnerSection: { borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: spacing.lg, gap: spacing.md },
  partnerHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  partnerTitleRow: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  partnerDesc: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  partnerNote: { fontSize: 13, color: colors.ink },
  requestForm: { gap: spacing.sm },
  requestBtn: { minHeight: 38, paddingHorizontal: 14, backgroundColor: colors.accent, alignSelf: "flex-start" },
  smallBtn: { minHeight: 34, paddingHorizontal: 12 },
  approveBtn: { backgroundColor: colors.accent },
  smallBtnText: { fontSize: 12, color: colors.ink },
  emptyBox: {
    paddingVertical: 18,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: tones.neutral300,
    borderRadius: radii.control,
    alignItems: "center",
  },
  reqList: { gap: spacing.sm },
  reqCard: {
    padding: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: tones.neutral50,
    gap: 6,
  },
  reqNames: { fontSize: 14, color: colors.ink },
  reqStatus: { fontSize: 11, color: colors.mutedStrong },
  reqActions: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  errorText: { fontSize: 12, color: tones.red700 },
  prefsList: { gap: 0 },
  rule: { height: 1, backgroundColor: colors.divider },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    backgroundColor: colors.surface,
  },
  footerText: { fontSize: 12, color: colors.mutedStrong },
});
