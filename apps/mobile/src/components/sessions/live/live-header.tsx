import { useState } from "react";
import { Platform, Pressable, Share, StyleSheet, TextInput, View } from "react-native";

import { formatSessionDate } from "@relly/core";
import { sessionResultsText } from "@relly/core/sessions/live-session-view";
import { borders, colors, radii, spacing, tones, typography } from "@relly/design-tokens";
import {
  BackButton,
  Button,
  ConfirmDialog,
  Dialog,
  MobileScrollIconButton,
  PageHeader,
  PencilIcon,
  Popover,
  PressBox,
  RellyText,
} from "@/components/ui";
import { usePopover } from "@/components/ui/popover";
import { useAuth } from "@/lib/auth-context";
import type { LiveSnapshot } from "@/lib/live-session";
import {
  CopyIcon,
  DownloadIcon,
  GearIcon,
  LinkIcon,
  LogOutIcon,
  SwapIcon,
  TrashIcon,
  UndoIcon,
} from "../session-icons";
import { errorMessage, type SessionWrites } from "./use-session-writes";

export interface SessionMenuHandlers {
  readonly groupId: string;
  readonly snapshot: LiveSnapshot;
  readonly playerNames: Readonly<Record<string, string>>;
  readonly latestRoundNumber?: number;
  readonly onOpenSettings: () => void;
  readonly onEditLineup?: () => void;
  readonly onUndoLatestRound?: () => void;
  readonly onEndSession: () => void;
  readonly onDeleted: () => void;
  readonly onDuplicated: (newSessionId: string) => void;
  readonly writes: SessionWrites;
}

/** Back button, Settings, and the organizer's overflow menu at the top of a live session. */
export function LiveSessionTopBar({
  onBack,
  handlers,
}: {
  readonly onBack: () => void;
  readonly handlers: SessionMenuHandlers;
}) {
  const { canOrganize } = handlers.snapshot.viewer;
  return (
    <PageHeader style={styles.topRow}>
      <BackButton label="Group" onPress={onBack} />
      <View style={styles.topActions}>
        <PressBox accessibilityLabel="Session Settings" onPress={handlers.onOpenSettings} style={styles.settingsBtn}>
          <GearIcon size={16} color={colors.ink} />
          <RellyText variant="extrabold" style={styles.settingsText}>Settings</RellyText>
        </PressBox>
        {canOrganize ? <SessionOptionsMenu handlers={handlers} /> : null}
      </View>
    </PageHeader>
  );
}

/** The unboxed heading: group dot + name, editable title, and start date when named. */
export function ActiveSessionHeader({
  groupId,
  groupName,
  sessionId,
  sessionName,
  startedAt,
  canEdit,
  writes,
}: {
  readonly groupId: string;
  readonly groupName: string | null;
  readonly sessionId: string;
  readonly sessionName: string | null;
  readonly startedAt: Date;
  readonly canEdit: boolean;
  readonly writes: SessionWrites;
}) {
  const { api } = useAuth();
  const displayName = sessionName?.trim() || formatSessionDate(startedAt);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(displayName);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const openEdit = () => {
    setDraft(displayName);
    setLocalError(null);
    setEditing(true);
  };

  const save = async () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      setLocalError("Enter a session name.");
      return;
    }
    if (trimmed === displayName) {
      setEditing(false);
      return;
    }
    setSaving(true);
    setLocalError(null);
    try {
      await api.sessions.rename(groupId, sessionId, trimmed);
      await writes.refresh();
      setEditing(false);
    } catch (failure) {
      setLocalError(errorMessage(failure, "Failed to update session name."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.headerBlock}>
      {groupName ? (
        <View style={styles.groupBadge}>
          <View style={styles.groupDot} />
          <RellyText variant="extrabold" style={styles.groupName} numberOfLines={1}>
            {groupName}
          </RellyText>
        </View>
      ) : null}

      {editing ? (
        <View style={styles.editBlock}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            accessibilityLabel="Session name"
            maxLength={80}
            autoFocus
            editable={!saving}
            returnKeyType="done"
            onSubmitEditing={() => void save()}
            style={styles.inlineInput}
          />
          <View style={styles.inlineActions}>
            <Button label="Save" size="sm" loading={saving} disabled={!draft.trim()} onPress={() => void save()} />
            <Button label="Cancel" variant="secondary" size="sm" disabled={saving} onPress={() => setEditing(false)} />
          </View>
          {localError ? (
            <RellyText variant="bold" accessibilityRole="alert" style={styles.errorText}>
              {localError}
            </RellyText>
          ) : null}
        </View>
      ) : (
        <View style={styles.titleRow}>
          <RellyText variant="display" style={styles.title} accessibilityRole="header">
            {displayName.toUpperCase()}
          </RellyText>
          {canEdit ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Edit session name"
              hitSlop={10}
              onPress={openEdit}
            >
              {({ pressed }) => (
                <View style={[styles.pencilBtn, pressed && styles.pencilPressed]}>
                  <PencilIcon size={16} color={colors.mutedStrong} />
                </View>
              )}
            </Pressable>
          ) : null}
        </View>
      )}

      {sessionName?.trim() ? (
        <RellyText variant="bold" style={styles.startedDate}>
          Started {formatSessionDate(startedAt)}
        </RellyText>
      ) : null}
    </View>
  );
}

/** The `···` button and popover menu for organizer session actions. */
export function SessionOptionsMenu({
  handlers,
  compact = false,
}: {
  readonly handlers: SessionMenuHandlers;
  /** True inside the sticky scroll header. */
  readonly compact?: boolean;
}) {
  const { api } = useAuth();
  const { ref: menuAnchorRef, anchor: menuAnchor, open: openMenu, close: closeMenu } = usePopover();
  const { groupId, snapshot, playerNames, latestRoundNumber, writes } = handlers;
  const { session, startedRounds } = snapshot;
  const displayName = session.name?.trim() || formatSessionDate(session.startedAt);

  const [linkCopied, setLinkCopied] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameValue, setRenameValue] = useState(session.name ?? "");
  const [renameError, setRenameError] = useState<string | null>(null);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleShare = async () => {
    const sharePath = `/g/${groupId}/sessions/${session.id}`;
    const url =
      Platform.OS === "web" && typeof window !== "undefined"
        ? `${window.location.origin}${sharePath}`
        : sharePath;
    if (Platform.OS === "web" && typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url).catch(() => {});
      setLinkCopied(true);
      setTimeout(() => {
        setLinkCopied(false);
        closeMenu();
      }, 900);
      return;
    }
    closeMenu();
    await Share.share({ message: url }).catch(() => {});
  };

  const handleExport = async () => {
    closeMenu();
    const text = sessionResultsText(snapshot.groupName ?? undefined, displayName, startedRounds, playerNames);
    if (Platform.OS === "web" && typeof document !== "undefined") {
      const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `session-${session.id}-results.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      return;
    }
    await Share.share({ message: text }).catch(() => {});
  };

  const confirmRename = async () => {
    const trimmed = renameValue.trim();
    if (!trimmed || busy) return;
    if (trimmed === (session.name ?? "").trim()) {
      setRenameOpen(false);
      return;
    }
    setBusy(true);
    setRenameError(null);
    try {
      await api.sessions.rename(groupId, session.id, trimmed);
      await writes.refresh();
      setRenameOpen(false);
    } catch (failure) {
      setRenameError(errorMessage(failure, "Failed to rename session."));
    } finally {
      setBusy(false);
    }
  };

  const confirmDuplicate = async () => {
    setBusy(true);
    setModalError(null);
    try {
      const { session: next } = await api.sessions.duplicate(groupId, session.id);
      setDuplicateOpen(false);
      await writes.refresh();
      handlers.onDuplicated(next.id);
    } catch (failure) {
      setModalError(errorMessage(failure, "Failed to duplicate session."));
    } finally {
      setBusy(false);
    }
  };

  const confirmDelete = async () => {
    setBusy(true);
    setModalError(null);
    try {
      await api.sessions.delete(groupId, session.id);
      setDeleteOpen(false);
      handlers.onDeleted();
    } catch (failure) {
      setModalError(errorMessage(failure, "Failed to delete session."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <View ref={menuAnchorRef} collapsable={false}>
        {compact ? (
          <MobileScrollIconButton accessibilityLabel="Open session options" onPress={openMenu}>
            <RellyText variant="extrabold" style={styles.moreText}>···</RellyText>
          </MobileScrollIconButton>
        ) : (
          <PressBox accessibilityLabel="Session options" onPress={openMenu} style={styles.moreBtn}>
            <RellyText variant="extrabold" style={styles.moreText}>···</RellyText>
          </PressBox>
        )}
      </View>

      <Popover anchor={menuAnchor} onClose={closeMenu} align="right" width={250} maxHeight={420} label="Session actions">
        <MenuRow
          icon={<LinkIcon size={17} color={linkCopied ? tones.emerald700 : colors.ink} />}
          label={linkCopied ? "Link Copied!" : "Share Session Link"}
          onPress={() => void handleShare()}
        />
        <MenuRow
          icon={<DownloadIcon size={17} color={colors.ink} />}
          label="Export Results"
          onPress={() => void handleExport()}
        />
        <MenuRow
          icon={<PencilIcon size={17} color={colors.ink} />}
          label="Rename Session"
          onPress={() => {
            closeMenu();
            setRenameValue(session.name ?? "");
            setRenameError(null);
            setRenameOpen(true);
          }}
        />
        <MenuRow
          icon={<CopyIcon size={17} color={colors.ink} />}
          label="Duplicate Session"
          onPress={() => {
            closeMenu();
            setModalError(null);
            setDuplicateOpen(true);
          }}
        />
        {handlers.onEditLineup && latestRoundNumber ? (
          <MenuRow
            icon={<SwapIcon size={17} color={colors.ink} />}
            label={`Edit Round ${latestRoundNumber} Lineup`}
            onPress={() => {
              closeMenu();
              handlers.onEditLineup?.();
            }}
          />
        ) : null}
        {handlers.onUndoLatestRound && latestRoundNumber ? (
          <MenuRow
            icon={<UndoIcon size={17} color={colors.ink} />}
            label={`Undo Round ${latestRoundNumber}`}
            onPress={() => {
              closeMenu();
              handlers.onUndoLatestRound?.();
            }}
          />
        ) : null}
        <View style={styles.separator} />
        <MenuRow
          icon={<LogOutIcon size={17} color={colors.dangerText} />}
          label="End Session"
          danger
          onPress={() => {
            closeMenu();
            handlers.onEndSession();
          }}
        />
        <MenuRow
          icon={<TrashIcon size={17} color={colors.dangerText} />}
          label="Delete Session"
          danger
          onPress={() => {
            closeMenu();
            setModalError(null);
            setDeleteOpen(true);
          }}
        />
      </Popover>

      <Dialog
        visible={renameOpen}
        onClose={() => !busy && setRenameOpen(false)}
        title="Rename Session"
        description="Enter a new name for this session."
        dismissable={!busy}
      >
        <View style={styles.renameStack}>
          <RellyText variant="bold" style={styles.fieldLabel}>Session Name</RellyText>
          <TextInput
            value={renameValue}
            onChangeText={setRenameValue}
            placeholder="Session name..."
            placeholderTextColor={colors.muted}
            maxLength={80}
            editable={!busy}
            autoFocus
            returnKeyType="done"
            onSubmitEditing={() => void confirmRename()}
            style={styles.inlineInput}
          />
          {renameError ? (
            <RellyText variant="bold" accessibilityRole="alert" style={styles.errorText}>
              {renameError}
            </RellyText>
          ) : null}
          <View style={styles.modalActions}>
            <Button label="Cancel" variant="secondary" size="sm" disabled={busy} onPress={() => setRenameOpen(false)} />
            <Button
              label={busy ? "Saving..." : "Save"}
              size="sm"
              loading={busy}
              disabled={!renameValue.trim()}
              onPress={() => void confirmRename()}
            />
          </View>
        </View>
      </Dialog>

      <ConfirmDialog
        visible={duplicateOpen}
        onClose={() => setDuplicateOpen(false)}
        onConfirm={() => void confirmDuplicate()}
        title="Duplicate Session"
        message={`Are you sure you want to duplicate the session "${displayName}"? A new session will be created with attendance copied from the end of this session, and its name will be set to today's date.`}
        confirmLabel={busy ? "Duplicating..." : "Duplicate Session"}
        confirmVariant="primary"
        pending={busy}
        error={modalError}
      />

      <ConfirmDialog
        visible={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => void confirmDelete()}
        title="Delete Session"
        message={`Are you sure you want to delete the session "${displayName}"? All rounds, matches, and scores in this session will be permanently deleted. This action cannot be undone.`}
        confirmLabel={busy ? "Deleting..." : "Delete Session"}
        confirmVariant="danger"
        pending={busy}
        error={modalError}
      />
    </>
  );
}

function MenuRow({
  icon,
  label,
  danger = false,
  onPress,
}: {
  readonly icon: React.ReactNode;
  readonly label: string;
  readonly danger?: boolean;
  readonly onPress: () => void;
}) {
  return (
    <Pressable accessibilityRole="menuitem" onPress={onPress}>
      {({ pressed }) => (
        <View style={[styles.menuRow, pressed && styles.menuRowPressed]}>
          {icon}
          <RellyText variant="bold" style={[styles.menuText, danger && styles.menuTextDanger]}>
            {label}
          </RellyText>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  topActions: { flexDirection: "row", alignItems: "center", gap: 6 },
  settingsBtn: { minHeight: 44, gap: 6, paddingHorizontal: 12 },
  settingsText: { fontSize: 14, color: colors.ink },
  moreBtn: { width: 44, height: 44 },
  moreText: { fontSize: 18, lineHeight: 20, color: colors.ink },
  headerBlock: { gap: 4 },
  groupBadge: { flexDirection: "row", alignItems: "center", gap: 8 },
  groupDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.accent,
    borderWidth: 1,
    borderColor: colors.ink,
  },
  groupName: { fontSize: 12, lineHeight: 16, letterSpacing: 0.3, color: tones.neutral800 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  title: { fontSize: 30, lineHeight: 32, color: colors.ink, flexShrink: 1 },
  pencilBtn: { padding: 6, borderRadius: 8 },
  pencilPressed: { backgroundColor: colors.menuHover },
  startedDate: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
  editBlock: { gap: spacing.sm },
  inlineInput: {
    minHeight: 44,
    paddingHorizontal: 12,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.control,
    backgroundColor: colors.white,
    fontFamily: "PlusJakartaSans_700Bold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  inlineActions: { flexDirection: "row", gap: spacing.sm },
  errorText: { fontSize: 12, lineHeight: 16, color: tones.red700 },
  separator: { height: 1, backgroundColor: tones.neutral300, marginVertical: 4 },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 46,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  menuRowPressed: { backgroundColor: colors.menuActive },
  menuText: { fontSize: 15, color: colors.ink },
  menuTextDanger: { color: colors.dangerText },
  renameStack: { gap: spacing.md },
  fieldLabel: { fontSize: 12, color: colors.ink },
  modalActions: { flexDirection: "row", justifyContent: "flex-end", gap: spacing.sm },
});
