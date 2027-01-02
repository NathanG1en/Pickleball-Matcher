import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useMemo, useState } from "react";
import { Alert, Pressable, Share, StyleSheet, Switch, TextInput, View } from "react-native";

import {
  ApiClientError,
  type GroupDashboardResponse,
  type RosterPlayerSummary,
} from "@relly/api-client";
import type { GroupOrganizerPermissionKey, GroupOrganizerPermissions } from "@relly/core";
import {
  GROUP_MEMBER_PERMISSION_DEFINITIONS,
  GROUP_ORGANIZER_PERMISSION_DEFINITIONS,
  SESSION_REVISION_WINDOW_PRESETS,
  type PermissionDefinition,
} from "@relly/core/auth/group-permissions";
import { borders, colors, radii, typography } from "@relly/design-tokens";
import {
  AlertTriangleIcon,
  BottomSheet,
  Button,
  CheckIcon,
  CopyIcon,
  CrownIcon,
  InfoIcon,
  LockIcon,
  LogOutIcon,
  RellyText,
  SearchIcon,
  SegmentedTabs,
  TextField,
  Trash2Icon,
  XIcon,
} from "@/components/ui";
import { useAuth } from "@/lib/auth-context";
import { hardShadow } from "@/lib/hard-shadow";
import { ConfirmGroupNameSheet } from "./confirm-group-name-sheet";

type SettingsTabId = "general" | "organizers" | "permissions" | "danger";

export function GroupSettingsSheet({
  visible,
  onClose,
  dashboard,
}: {
  readonly visible: boolean;
  readonly onClose: () => void;
  readonly dashboard: GroupDashboardResponse;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { api } = useAuth();
  const { group, permissions, settings, roster, viewer } = dashboard;
  const groupId = group.id;

  const canLeave = Boolean(viewer.isPartOfGroup && !permissions.isHost && viewer.accountId);

  const availableTabs = useMemo<readonly { readonly id: SettingsTabId; readonly label: string }[]>(() => {
    if (!settings) return [];
    const tabs: { id: SettingsTabId; label: string }[] = [{ id: "general", label: "General" }];
    if (settings.canManageOrganizers) tabs.push({ id: "organizers", label: "Organizers" });
    tabs.push({ id: "permissions", label: "Permissions" });
    if (settings.canDelete || canLeave) tabs.push({ id: "danger", label: "Danger" });
    return tabs;
  }, [settings, canLeave]);

  const [selectedTab, setSelectedTab] = useState<SettingsTabId>("general");
  const activeTab: SettingsTabId = availableTabs.some((t) => t.id === selectedTab)
    ? selectedTab
    : (availableTabs[0]?.id ?? "general");

  // General state
  const [name, setName] = useState(group.name);
  const [isPublic, setIsPublic] = useState(group.isPublic);
  const [generalMsg, setGeneralMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Organizers state
  const [orgSearch, setOrgSearch] = useState("");
  const [stagedAdd, setStagedAdd] = useState<readonly string[]>([]);
  const [stagedRemove, setStagedRemove] = useState<readonly string[]>([]);
  const [orgMsg, setOrgMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Permissions state
  const [perms, setPerms] = useState<GroupOrganizerPermissions>(
    () =>
      settings?.permissions ?? {
        edit_group_name: false,
        edit_group_privacy: false,
        manage_organizers: false,
        manage_member_permissions: false,
        delete_group: false,
        members_revise_session: false,
        members_revise_session_window_hours: 24,
        members_start_open_play: false,
      },
  );
  const [permMsg, setPermMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  // Sync baseline when group changes
  const [syncedKey, setSyncedKey] = useState(`${group.id}:${group.name}:${group.isPublic}`);
  const nextSyncKey = `${group.id}:${group.name}:${group.isPublic}:${JSON.stringify(settings?.permissions ?? null)}`;
  if (nextSyncKey !== syncedKey) {
    setSyncedKey(nextSyncKey);
    setName(group.name);
    setIsPublic(group.isPublic);
    if (settings) setPerms(settings.permissions);
    setStagedAdd([]);
    setStagedRemove([]);
  }

  // Delete confirmation sheet state
  const [deleteSheetOpen, setDeleteSheetOpen] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const generalHasChanges = Boolean(
    settings &&
      ((settings.canEditName && name.trim() !== group.name.trim()) ||
        (settings.canEditPrivacy && isPublic !== group.isPublic)),
  );

  const saveGeneral = useMutation({
    mutationFn: () => {
      const payload: { name?: string; isPublic?: boolean } = {};
      if (settings?.canEditName && name.trim() !== group.name.trim()) {
        payload.name = name.trim();
      }
      if (settings?.canEditPrivacy && isPublic !== group.isPublic) {
        payload.isPublic = isPublic;
      }
      return api.groups.update(groupId, payload);
    },
    onSuccess: () => {
      setGeneralMsg({ kind: "ok", text: "General settings saved successfully." });
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      void queryClient.invalidateQueries({ queryKey: ["groups-discover"] });
    },
    onError: (err) => {
      setGeneralMsg({
        kind: "err",
        text: err instanceof ApiClientError ? err.message : "Failed to save settings.",
      });
    },
  });

  const currentOrganizers = useMemo(
    () => roster.filter((p) => (p.isHost || p.isOrganizer) && p.accountId),
    [roster],
  );
  const displayOrganizers = useMemo(
    () => currentOrganizers.filter((o) => !stagedRemove.includes(o.accountId!)),
    [currentOrganizers, stagedRemove],
  );
  const candidatePlayers = useMemo(() => {
    const activeOrgIds = new Set(displayOrganizers.map((o) => o.accountId!));
    const q = orgSearch.trim().toLowerCase().replace(/^@/, "");
    return roster.filter((p) => {
      if (!p.accountId || activeOrgIds.has(p.accountId)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) || (p.username ?? "").toLowerCase().includes(q)
      );
    });
  }, [roster, displayOrganizers, orgSearch]);

  const orgHasChanges = stagedAdd.length > 0 || stagedRemove.length > 0;

  const saveOrganizers = useMutation({
    mutationFn: () =>
      api.groups.updateOrganizers(groupId, {
        addAccountIds: stagedAdd,
        removeAccountIds: stagedRemove,
      }),
    onSuccess: () => {
      setStagedAdd([]);
      setStagedRemove([]);
      setOrgMsg({ kind: "ok", text: "Organizers updated successfully." });
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    },
    onError: (err) => {
      setOrgMsg({
        kind: "err",
        text: err instanceof ApiClientError ? err.message : "Failed to update organizers.",
      });
    },
  });

  const permHasChanges = Boolean(
    settings &&
      (perms.edit_group_name !== settings.permissions.edit_group_name ||
        perms.edit_group_privacy !== settings.permissions.edit_group_privacy ||
        perms.manage_organizers !== settings.permissions.manage_organizers ||
        perms.manage_member_permissions !== settings.permissions.manage_member_permissions ||
        perms.delete_group !== settings.permissions.delete_group ||
        perms.members_revise_session !== settings.permissions.members_revise_session ||
        perms.members_revise_session_window_hours !==
          settings.permissions.members_revise_session_window_hours ||
        perms.members_start_open_play !== settings.permissions.members_start_open_play),
  );

  const savePermissions = useMutation({
    mutationFn: () => api.groups.update(groupId, { permissions: perms }),
    onSuccess: () => {
      setPermMsg({ kind: "ok", text: "Permissions saved successfully." });
      void queryClient.invalidateQueries({ queryKey: ["group", groupId] });
    },
    onError: (err) => {
      setPermMsg({
        kind: "err",
        text: err instanceof ApiClientError ? err.message : "Failed to save permissions.",
      });
    },
  });

  const leaveGroup = useMutation({
    mutationFn: () => api.groups.leave(groupId),
    onSuccess: () => {
      onClose();
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      void queryClient.invalidateQueries({ queryKey: ["groups-discover"] });
      router.replace("/(tabs)/groups");
    },
    onError: (err) => {
      Alert.alert(
        "Could not leave group",
        err instanceof ApiClientError ? err.message : "Please try again.",
      );
    },
  });

  const deleteGroup = useMutation({
    mutationFn: (confirmationName: string) => api.groups.delete(groupId, confirmationName),
    onSuccess: () => {
      setDeleteSheetOpen(false);
      onClose();
      void queryClient.invalidateQueries({ queryKey: ["groups"] });
      void queryClient.invalidateQueries({ queryKey: ["groups-discover"] });
      router.replace("/(tabs)/groups");
    },
    onError: (err) => {
      setDeleteError(err instanceof ApiClientError ? err.message : "Unable to delete group.");
    },
  });

  function confirmLeave() {
    Alert.alert(
      "Leave Group?",
      dashboard.liveSessionWarning
        ? `${dashboard.liveSessionWarning} Leaving removes you from this group's roster.`
        : `Leave ${group.name}? Past match history is preserved.`,
      [
        { text: "Cancel", style: "cancel" },
        { text: "Leave", style: "destructive", onPress: () => leaveGroup.mutate() },
      ],
    );
  }

  // Non-organizer member view: simple options sheet with Leave Group
  if (!settings) {
    return (
      <BottomSheet visible={visible} onClose={onClose} title="GROUP OPTIONS" subtitle={group.name}>
        <Button
          label="Share Group Invite Link"
          variant="secondary"
          onPress={() => {
            onClose();
            void Share.share({
              message: `Join ${group.name} on Relly: https://relly.app/g/${groupId}/join`,
            });
          }}
        />
        {canLeave ? (
          <Button
            label={leaveGroup.isPending ? "Leaving…" : "Leave Group"}
            variant="danger"
            loading={leaveGroup.isPending}
            leftIcon={<LogOutIcon size={16} color={colors.ink} />}
            onPress={confirmLeave}
          />
        ) : null}
      </BottomSheet>
    );
  }

  const canEditOrgPerms = permissions.isHost;
  const canEditMemberPerms = permissions.isHost || settings.canManageMemberPermissions;
  const canSavePerms = canEditOrgPerms || canEditMemberPerms;

  function renderPermissionRow(def: PermissionDefinition) {
    const enabled = Boolean(perms[def.key]);
    const editable = def.scope === "organizer" ? canEditOrgPerms : canEditMemberPerms;
    const isRevision = def.key === "members_revise_session";
    const hours = perms.members_revise_session_window_hours;

    return (
      <View key={def.key} style={styles.permCard}>
        <View style={styles.permRow}>
          <View style={styles.flex}>
            <RellyText variant="bold" style={styles.permLabel}>
              {def.label}
            </RellyText>
            <RellyText variant="body" style={styles.permDesc}>
              {def.description}
            </RellyText>
          </View>
          {editable ? (
            <Switch
              value={enabled}
              onValueChange={() => {
                setPermMsg(null);
                setPerms((prev) => ({
                  ...prev,
                  [def.key as GroupOrganizerPermissionKey]: !prev[def.key],
                }));
              }}
              trackColor={{ false: colors.divider, true: colors.ink }}
              thumbColor={enabled ? colors.accent : colors.white}
            />
          ) : (
            <View style={[styles.statusBadge, enabled && styles.statusBadgeOn]}>
              <RellyText variant="bold" style={styles.statusBadgeText}>
                {enabled ? "Enabled" : "Disabled"}
              </RellyText>
            </View>
          )}
        </View>

        {isRevision && enabled ? (
          <View style={styles.windowRow}>
            <RellyText variant="bold" style={styles.windowLabel}>
              Editing window after session ends
            </RellyText>
            <View style={styles.presetWrap}>
              {SESSION_REVISION_WINDOW_PRESETS.map((preset) => {
                const active = hours === preset.value;
                return (
                  <Pressable
                    key={String(preset.value)}
                    disabled={!editable}
                    onPress={() => {
                      setPermMsg(null);
                      setPerms((prev) => ({
                        ...prev,
                        members_revise_session_window_hours: preset.value,
                      }));
                    }}
                  >
                    <View style={[styles.presetChip, active && styles.presetChipActive]}>
                      <RellyText variant="bold" style={styles.presetText}>
                        {preset.label}
                      </RellyText>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </View>
    );
  }

  return (
    <>
      <BottomSheet visible={visible} onClose={onClose} title="GROUP SETTINGS" subtitle={group.name}>
        {/* Underline tabs */}
        <View style={styles.underlineTabs}>
          {availableTabs.map((tab) => {
            const active = activeTab === tab.id;
            const isDanger = tab.id === "danger";
            return (
              <Pressable
                key={tab.id}
                style={styles.flex}
                onPress={() => setSelectedTab(tab.id)}
                accessibilityRole="tab"
              >
                <View
                  style={[
                    styles.underlineTab,
                    active && (isDanger ? styles.underlineTabDanger : styles.underlineTabActive),
                  ]}
                >
                  <RellyText
                    variant={active ? "extrabold" : "bold"}
                    style={[
                      styles.underlineText,
                      isDanger && styles.dangerText,
                      !active && !isDanger && styles.mutedText,
                    ]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </RellyText>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* GENERAL TAB */}
        {activeTab === "general" ? (
          <View style={styles.stack}>
            {generalMsg ? (
              <View style={[styles.banner, generalMsg.kind === "ok" ? styles.bannerOk : styles.bannerErr]}>
                <RellyText variant="bold" style={styles.bannerText}>
                  {generalMsg.text}
                </RellyText>
              </View>
            ) : null}

            <TextField
              label="Group Name"
              value={name}
              editable={settings.canEditName}
              onChangeText={(val) => {
                setName(val);
                if (generalMsg) setGeneralMsg(null);
              }}
              placeholder="Enter group name"
            />

            <View style={styles.fieldGroup}>
              <View style={styles.labelRow}>
                <RellyText variant="bold" style={styles.fieldLabel}>
                  Group Privacy
                </RellyText>
                <RellyText variant="bold" style={styles.smallMeta}>
                  Currently: {isPublic ? "Public" : "Private"}
                </RellyText>
              </View>

              <SegmentedTabs
                value={isPublic ? "public" : "private"}
                onChange={(nextVal) => {
                  if (!settings.canEditPrivacy) return;
                  setIsPublic(nextVal === "public");
                  if (generalMsg) setGeneralMsg(null);
                }}
                options={[
                  { value: "public", label: "Public" },
                  { value: "private", label: "Private" },
                ]}
              />

              <View style={styles.infoBox}>
                <InfoIcon size={14} color={colors.mutedStrong} />
                <View style={styles.flex}>
                  <RellyText variant="body" style={styles.smallMeta}>
                    Public: Anyone can find and join in group search.
                  </RellyText>
                  <RellyText variant="body" style={styles.smallMeta}>
                    Private: Hidden from search. Invite link only.
                  </RellyText>
                </View>
              </View>
            </View>

            <View style={styles.groupIdSection}>
              <RellyText variant="bold" style={styles.fieldLabel}>
                Group ID
              </RellyText>
              <View style={styles.groupIdRow}>
                <View style={styles.groupIdBox}>
                  <RellyText variant="mono" style={styles.groupIdText} numberOfLines={1}>
                    {groupId}
                  </RellyText>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Share Group ID"
                  onPress={() => void Share.share({ message: groupId })}
                >
                  {({ pressed }) => (
                    <View
                      style={[
                        styles.copyBtn,
                        {
                          boxShadow: pressed ? hardShadow(1) : hardShadow(2),
                          transform: pressed
                            ? [{ translateX: 1 }, { translateY: 1 }]
                            : [{ translateX: 0 }, { translateY: 0 }],
                        },
                      ]}
                    >
                      <CopyIcon size={14} color={colors.ink} />
                      <RellyText variant="bold" style={styles.copyText}>
                        Share ID
                      </RellyText>
                    </View>
                  )}
                </Pressable>
              </View>
            </View>

            <Button
              label={saveGeneral.isPending ? "Saving Changes…" : "Save Changes"}
              loading={saveGeneral.isPending}
              disabled={!generalHasChanges || !name.trim()}
              onPress={() => saveGeneral.mutate()}
            />
          </View>
        ) : null}

        {/* ORGANIZERS TAB */}
        {activeTab === "organizers" && settings.canManageOrganizers ? (
          <View style={styles.stack}>
            {orgMsg ? (
              <View style={[styles.banner, orgMsg.kind === "ok" ? styles.bannerOk : styles.bannerErr]}>
                <RellyText variant="bold" style={styles.bannerText}>
                  {orgMsg.text}
                </RellyText>
              </View>
            ) : null}

            <RellyText variant="extrabold" style={styles.microHeading}>
              CURRENT ORGANIZERS ({displayOrganizers.length + stagedAdd.length})
            </RellyText>

            <View style={styles.borderedList}>
              {displayOrganizers.map((org: RosterPlayerSummary, idx: number) => (
                <View key={org.id} style={[styles.orgRow, idx > 0 && styles.rowBorder]}>
                  <View style={styles.flex}>
                    <RellyText variant="extrabold" style={styles.rowTitle} numberOfLines={1}>
                      {org.name}
                    </RellyText>
                    {org.username ? (
                      <RellyText variant="bold" style={styles.smallMeta}>
                        @{org.username}
                      </RellyText>
                    ) : null}
                  </View>
                  {org.isHost ? (
                    <View style={[styles.roleChip, styles.roleChipHost]}>
                      <CrownIcon size={12} color={colors.ink} />
                      <RellyText variant="bold" style={styles.roleChipText}>
                        Host
                      </RellyText>
                    </View>
                  ) : (
                    <View style={styles.rowRight}>
                      <View style={[styles.roleChip, styles.roleChipOrg]}>
                        <RellyText variant="bold" style={styles.roleChipText}>
                          Organizer
                        </RellyText>
                      </View>
                      <Pressable
                        onPress={() => {
                          setOrgMsg(null);
                          setStagedRemove((prev) => [...prev, org.accountId!]);
                        }}
                        hitSlop={8}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${org.name} as organizer`}
                      >
                        <View style={styles.trashBtn}>
                          <Trash2Icon size={14} color={colors.dangerText} />
                        </View>
                      </Pressable>
                    </View>
                  )}
                </View>
              ))}

              {stagedAdd.map((accId) => {
                const p = roster.find((r) => r.accountId === accId);
                if (!p) return null;
                return (
                  <View key={accId} style={[styles.orgRow, styles.rowBorder, styles.stagedAddRow]}>
                    <View style={styles.flex}>
                      <RellyText variant="extrabold" style={styles.rowTitle} numberOfLines={1}>
                        {p.name}
                      </RellyText>
                    </View>
                    <View style={styles.rowRight}>
                      <View style={[styles.roleChip, styles.roleChipStaged]}>
                        <RellyText variant="bold" style={styles.roleChipText}>
                          Staged Add
                        </RellyText>
                      </View>
                      <Pressable
                        onPress={() => setStagedAdd((prev) => prev.filter((id) => id !== accId))}
                        hitSlop={8}
                      >
                        <XIcon size={15} color={colors.ink} />
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>

            {stagedRemove.length > 0 ? (
              <View style={styles.stackTight}>
                {stagedRemove.map((accId) => {
                  const org = currentOrganizers.find((o) => o.accountId === accId);
                  if (!org) return null;
                  return (
                    <View key={accId} style={styles.undoRow}>
                      <RellyText variant="bold" style={styles.dangerText}>
                        Staged for removal: {org.name}
                      </RellyText>
                      <Pressable
                        onPress={() => setStagedRemove((prev) => prev.filter((id) => id !== accId))}
                      >
                        <RellyText variant="extrabold" style={styles.undoLink}>
                          Undo
                        </RellyText>
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            ) : null}

            <RellyText variant="extrabold" style={styles.microHeading}>
              ASSIGN ORGANIZERS FROM ROSTER
            </RellyText>

            <View style={styles.searchBox}>
              <SearchIcon size={16} color={colors.muted} />
              <TextInput
                value={orgSearch}
                onChangeText={setOrgSearch}
                placeholder="Filter roster by name or @username..."
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                style={styles.searchInput}
              />
            </View>

            <View style={styles.borderedList}>
              {candidatePlayers.length === 0 ? (
                <View style={styles.emptyPad}>
                  <RellyText variant="bold" style={styles.smallMeta}>
                    No eligible members found.
                  </RellyText>
                </View>
              ) : (
                candidatePlayers.map((p, idx) => {
                  const checked = stagedAdd.includes(p.accountId!);
                  return (
                    <Pressable
                      key={p.id}
                      onPress={() => {
                        setOrgMsg(null);
                        setStagedAdd((prev) =>
                          prev.includes(p.accountId!)
                            ? prev.filter((id) => id !== p.accountId!)
                            : [...prev, p.accountId!],
                        );
                      }}
                    >
                      <View
                        style={[
                          styles.orgRow,
                          idx > 0 && styles.rowBorder,
                          checked && styles.stagedAddRow,
                        ]}
                      >
                        <View style={[styles.checkBox, checked && styles.checkBoxChecked]}>
                          {checked ? <CheckIcon size={13} color={colors.accent} strokeWidth={3} /> : null}
                        </View>
                        <View style={styles.flex}>
                          <RellyText variant="extrabold" style={styles.rowTitle}>
                            {p.name}
                          </RellyText>
                          {p.username ? (
                            <RellyText variant="bold" style={styles.smallMeta}>
                              @{p.username}
                            </RellyText>
                          ) : null}
                        </View>
                        <RellyText variant="bold" style={styles.smallMeta}>
                          {checked ? "Selected" : "Select"}
                        </RellyText>
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>

            <Button
              label={saveOrganizers.isPending ? "Saving Changes…" : "Save Changes"}
              loading={saveOrganizers.isPending}
              disabled={!orgHasChanges}
              onPress={() => saveOrganizers.mutate()}
            />
          </View>
        ) : null}

        {/* PERMISSIONS TAB */}
        {activeTab === "permissions" ? (
          <View style={styles.stack}>
            {permMsg ? (
              <View style={[styles.banner, permMsg.kind === "ok" ? styles.bannerOk : styles.bannerErr]}>
                <RellyText variant="bold" style={styles.bannerText}>
                  {permMsg.text}
                </RellyText>
              </View>
            ) : null}

            {!permissions.isHost ? (
              <View style={styles.infoBox}>
                <LockIcon size={14} color={colors.mutedStrong} />
                <RellyText variant="bold" style={[styles.smallMeta, styles.flex]}>
                  {canEditMemberPerms
                    ? "Organizer permissions are managed by the host. You can edit member permissions below."
                    : "Read-only view. Configured by the group host."}
                </RellyText>
              </View>
            ) : null}

            <RellyText variant="display" style={styles.subTitle}>
              ORGANIZER PERMISSIONS
            </RellyText>
            {GROUP_ORGANIZER_PERMISSION_DEFINITIONS.map(renderPermissionRow)}

            <RellyText variant="display" style={styles.subTitle}>
              REGULAR MEMBER PERMISSIONS
            </RellyText>
            {GROUP_MEMBER_PERMISSION_DEFINITIONS.map(renderPermissionRow)}

            {canSavePerms ? (
              <Button
                label={savePermissions.isPending ? "Saving Permissions…" : "Save Permissions"}
                loading={savePermissions.isPending}
                disabled={!permHasChanges}
                onPress={() => savePermissions.mutate()}
              />
            ) : null}
          </View>
        ) : null}

        {/* DANGER ZONE TAB */}
        {activeTab === "danger" ? (
          <View style={styles.stack}>
            {canLeave ? (
              <View style={styles.dangerCard}>
                <RellyText variant="display" style={styles.subTitle}>
                  LEAVE THIS GROUP
                </RellyText>
                <RellyText variant="body" style={styles.smallMeta}>
                  Removes you from this group&apos;s roster and organizer list.
                </RellyText>
                <Button
                  label={leaveGroup.isPending ? "Leaving…" : "Leave Group"}
                  variant="secondary"
                  loading={leaveGroup.isPending}
                  leftIcon={<LogOutIcon size={15} color={colors.ink} />}
                  onPress={confirmLeave}
                />
              </View>
            ) : null}

            {settings.canDelete ? (
              <View style={[styles.dangerCard, styles.deleteCard]}>
                <View style={styles.deleteHeader}>
                  <AlertTriangleIcon size={18} color={colors.dangerText} />
                  <RellyText variant="display" style={[styles.subTitle, styles.dangerText]}>
                    DELETE THIS GROUP
                  </RellyText>
                </View>
                <RellyText variant="body" style={styles.smallMeta}>
                  Permanently deletes this group, its sessions, and brackets.
                </RellyText>
                <Button
                  label="Delete Group"
                  variant="danger"
                  leftIcon={<Trash2Icon size={15} color={colors.ink} />}
                  onPress={() => {
                    setDeleteError(null);
                    setDeleteSheetOpen(true);
                  }}
                />
              </View>
            ) : null}
          </View>
        ) : null}
      </BottomSheet>

      <ConfirmGroupNameSheet
        visible={deleteSheetOpen}
        onClose={() => setDeleteSheetOpen(false)}
        onConfirm={(val) => deleteGroup.mutate(val)}
        title="Delete Group"
        description="You are about to permanently delete this group. Enter the group name to continue."
        groupName={group.name}
        confirmLabel="Delete Group"
        pendingLabel="Deleting…"
        isPending={deleteGroup.isPending}
        error={deleteError}
        onClearError={() => setDeleteError(null)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  stack: { gap: 14 },
  stackTight: { gap: 6 },
  underlineTabs: {
    flexDirection: "row",
    borderBottomWidth: 1.5,
    borderBottomColor: colors.divider,
  },
  underlineTab: {
    paddingVertical: 10,
    alignItems: "center",
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  underlineTabActive: { borderBottomColor: colors.ink },
  underlineTabDanger: { borderBottomColor: colors.dangerText },
  underlineText: { fontSize: 13, color: colors.ink },
  mutedText: { color: colors.mutedStrong },
  dangerText: { color: colors.dangerText },
  banner: {
    padding: 10,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
  },
  bannerOk: { backgroundColor: colors.accent },
  bannerErr: { backgroundColor: colors.danger },
  bannerText: { fontSize: 12, color: colors.ink },
  fieldGroup: { gap: 8 },
  labelRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  fieldLabel: { fontSize: 13, color: colors.ink },
  smallMeta: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  infoBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    borderRadius: radii.control,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.surfaceSubtle,
    padding: 10,
  },
  groupIdSection: {
    gap: 8,
    paddingTop: 10,
    borderTopWidth: borders.default,
    borderTopColor: colors.divider,
  },
  groupIdRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  groupIdBox: {
    flex: 1,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.disabledBg,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  groupIdText: { fontSize: 13, color: colors.ink },
  copyBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  copyText: { fontSize: 13, color: colors.ink },
  microHeading: { fontSize: 11, letterSpacing: 0.5, color: colors.ink },
  subTitle: { fontSize: 18, color: colors.ink },
  borderedList: {
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    overflow: "hidden",
  },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  orgRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  stagedAddRow: { backgroundColor: colors.accentSoft },
  rowTitle: { fontSize: 14, color: colors.ink },
  rowRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  roleChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    borderRadius: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  roleChipHost: { backgroundColor: colors.warning },
  roleChipOrg: { backgroundColor: colors.organizerRowHover },
  roleChipStaged: { backgroundColor: colors.accent },
  roleChipText: { fontSize: 11, color: colors.ink },
  trashBtn: {
    width: 30,
    height: 30,
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  undoRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.dangerText,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  undoLink: { fontSize: 12, color: colors.ink, textDecorationLine: "underline" },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radii.control,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  searchInput: {
    flex: 1,
    minHeight: 40,
    fontFamily: "PlusJakartaSans_600SemiBold",
    fontSize: typography.minInputFontSize,
    color: colors.ink,
  },
  emptyPad: { padding: 14, alignItems: "center" },
  checkBox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  checkBoxChecked: { backgroundColor: colors.ink },
  permCard: {
    borderRadius: 14,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
    padding: 12,
    gap: 10,
  },
  permRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 12,
  },
  permLabel: { fontSize: 13, color: colors.ink },
  permDesc: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong, marginTop: 2 },
  statusBadge: {
    borderRadius: 6,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.disabledBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  statusBadgeOn: { backgroundColor: colors.accent },
  statusBadgeText: { fontSize: 11, color: colors.ink },
  windowRow: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    gap: 8,
  },
  windowLabel: { fontSize: 12, color: colors.ink },
  presetWrap: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  presetChip: {
    borderRadius: 8,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  presetChipActive: { backgroundColor: colors.accent },
  presetText: { fontSize: 12, color: colors.ink },
  dangerCard: {
    borderRadius: 16,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    padding: 14,
    gap: 10,
  },
  deleteCard: { borderColor: colors.dangerText },
  deleteHeader: { flexDirection: "row", alignItems: "center", gap: 8 },
});
