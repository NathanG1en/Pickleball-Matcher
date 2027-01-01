"use client";

import type { StayTogetherPair } from "@/lib/matchmaking/types";
import { AddPlayerSheet } from "@/components/players/add-player-sheet";
import { SessionAttendanceTab } from "@/components/sessions/settings/session-attendance-tab";
import { SessionCourtsTab } from "@/components/sessions/settings/session-courts-tab";
import { SessionPartnersTab } from "@/components/sessions/settings/session-partners-tab";
import { SessionPreferencesTab } from "@/components/sessions/settings/session-preferences-tab";
import { SessionSettingsModal } from "@/components/sessions/settings/session-settings-modal";
import type { useSessionUiPreferences } from "@/components/sessions/use-session-ui-preferences";
import type {
  AttendanceRecord,
  PartnerRequestRecord,
  PlayerRecord,
  SessionRecord,
} from "@/lib/domain/types";
import type { SessionSettings } from "./use-session-settings";
import type { useAttendanceEditor } from "./use-attendance-editor";

/** The Session Settings modal with its attendance, courts, preferences and partners tabs. */
export function LiveSessionSettings({
  settings,
  attendanceEditor,
  preferences,
  groupId,
  session,
  players,
  attendance,
  pinnedPlayerIds,
  partnerRequests,
  currentViewerPlayerId,
  canManage,
  presentCount,
  isPending,
  isActionPending,
  isCourtConfigPending,
  onSavePairs,
  onBusyChange,
  onSessionUpdated,
}: {
  settings: SessionSettings;
  attendanceEditor: ReturnType<typeof useAttendanceEditor>;
  preferences: ReturnType<typeof useSessionUiPreferences>;
  groupId: string;
  session: SessionRecord;
  players: readonly PlayerRecord[];
  attendance: readonly AttendanceRecord[];
  pinnedPlayerIds: ReadonlySet<string>;
  partnerRequests: readonly PartnerRequestRecord[];
  currentViewerPlayerId: string | null;
  canManage: boolean;
  presentCount: number;
  isPending: boolean;
  isActionPending: boolean;
  isCourtConfigPending: boolean;
  onSavePairs: (pairs: readonly StayTogetherPair[]) => Promise<void>;
  onBusyChange: (busy: boolean) => void;
  onSessionUpdated: (updated: SessionRecord) => Promise<void>;
}) {
  const { tab } = settings;
  const { addSheet } = attendanceEditor;
  return (
    <>
      <SessionSettingsModal
        tab={tab}
        canManage={canManage}
        isPending={isPending}
        dialogRef={settings.dialogRef}
        presentCount={presentCount}
        courtCount={settings.courtCount}
        configCapacity={settings.configCapacity}
        configSitting={settings.configSitting}
        isOverCapacity={settings.isOverCapacity}
        hasDirtyCourtConfig={settings.hasDirtyCourtConfig}
        onTabChange={settings.setTab}
        onClose={settings.close}
        onSaveCourtConfig={settings.saveEditedCourts}
      >
        {tab === "attendance" && (
          <SessionAttendanceTab
            groupId={groupId}
            canManage={canManage}
            isPending={isPending}
            isCourtConfigPending={isCourtConfigPending}
            attendance={attendance}
            pinnedPlayerIds={pinnedPlayerIds}
            searchQuery={attendanceEditor.searchQuery}
            displayedPlayers={attendanceEditor.displayedPlayers}
            presentPlayers={attendanceEditor.presentPlayers}
            absentPlayers={attendanceEditor.absentPlayers}
            isPresentNow={attendanceEditor.isPresentNow}
            onSearchQueryChange={attendanceEditor.setSearchQuery}
            onToggleAttendance={attendanceEditor.toggleAttendance}
            onOpenAddSheet={addSheet.open}
            showRebalancePrompt={settings.shouldShowRebalancePrompt}
            isOverCapacity={settings.isOverCapacity}
            presentCount={presentCount}
            courtCount={settings.courtCount}
            choices={settings.rebalanceChoices}
            isChoiceCurrent={settings.isChoiceCurrent}
            onApplyChoice={settings.applyChoice}
            onDismissRebalancePrompt={settings.dismissRebalancePrompt}
          />
        )}
        {tab === "court_config" && canManage && (
          <SessionCourtsTab
            isPending={isPending}
            isCourtConfigPending={isCourtConfigPending}
            presentCount={presentCount}
            courtCount={settings.courtCount}
            courtPlayerCounts={settings.courtPlayerCounts}
            choices={settings.rebalanceChoices}
            isChoiceCurrent={settings.isChoiceCurrent}
            onApplyChoice={settings.applyChoice}
            onDecrease={settings.decreaseCourts}
            onIncrease={settings.increaseCourts}
            onCourtSizeChange={settings.resizeCourt}
          />
        )}
        {tab === "preferences" && canManage && (
          <SessionPreferencesTab
            confirmMatchups={preferences.confirmMatchups}
            showFirstServer={preferences.showFirstServer}
            skipManualEditPrompts={preferences.skipManualEditPrompts}
            onConfirmMatchupsChange={preferences.setConfirmMatchups}
            onShowFirstServerChange={preferences.setShowFirstServer}
            onManualEditPromptsChange={preferences.setManualEditPrompts}
          />
        )}
        {(tab === "partners" || tab === "stay_together") && (
          <SessionPartnersTab
            groupId={groupId}
            session={session}
            players={players}
            attendance={attendance}
            currentViewerPlayerId={currentViewerPlayerId}
            canManage={canManage}
            partnerRequests={partnerRequests}
            isPending={isPending}
            isActionPending={isActionPending}
            onSavePairs={onSavePairs}
            onBusyChange={onBusyChange}
            onSessionUpdated={onSessionUpdated}
          />
        )}
      </SessionSettingsModal>

      {canManage && (
        <AddPlayerSheet
          isOpen={addSheet.isOpen}
          onClose={addSheet.close}
          groupId={groupId}
          mode="session"
          canManageAccounts={true}
          initialAddMode={addSheet.mode}
          initialSearchUsername={addSheet.initialSearch}
          onAddAccount={addSheet.addAccount}
          onAddSharedGuest={addSheet.addSharedGuest}
          onAddGuest={addSheet.addGuest}
        />
      )}
    </>
  );
}
