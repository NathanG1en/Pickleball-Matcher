"use client";
import { UnsavedChangesBanner } from "./unsaved-changes-banner";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateGroupPermissionsAction } from "@/app/actions/group-settings";
import {
  type GroupOrganizerPermissions,
  type GroupOrganizerPermissionKey,
} from "@/lib/domain/types";
import {
  GROUP_MEMBER_PERMISSION_DEFINITIONS,
  GROUP_ORGANIZER_PERMISSION_DEFINITIONS,
  SESSION_REVISION_WINDOW_PRESETS,
  parseGroupOrganizerPermissions,
  type PermissionDefinition,
} from "@/lib/auth/group-permissions";
import { LockIcon } from "@/components/ui/icons";

export interface PermissionsTabProps {
  groupId: string;
  isHost: boolean;
  initialPermissions?: GroupOrganizerPermissions | null;
  onSaved?: (newPermissions: GroupOrganizerPermissions) => void;
}

export function PermissionsTab({
  groupId,
  isHost,
  initialPermissions,
  onSaved,
}: PermissionsTabProps) {
  const router = useRouter();

  const parsedInitial = parseGroupOrganizerPermissions(initialPermissions);

  const [committedPermissions, setCommittedPermissions] = useState<GroupOrganizerPermissions>(parsedInitial);
  const [permissions, setPermissions] = useState<GroupOrganizerPermissions>(parsedInitial);

  const [saving, setSaving] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const canEditOrganizerPermissions = isHost;
  const canEditMemberPermissions = isHost || committedPermissions.manage_member_permissions;
  const canSave = canEditOrganizerPermissions || canEditMemberPermissions;

  const hasChanges = (
    permissions.edit_group_name !== committedPermissions.edit_group_name ||
    permissions.edit_group_privacy !== committedPermissions.edit_group_privacy ||
    permissions.manage_organizers !== committedPermissions.manage_organizers ||
    permissions.manage_member_permissions !== committedPermissions.manage_member_permissions ||
    permissions.delete_group !== committedPermissions.delete_group ||
    permissions.members_revise_session !== committedPermissions.members_revise_session ||
    permissions.members_revise_session_window_hours !== committedPermissions.members_revise_session_window_hours ||
    permissions.members_start_open_play !== committedPermissions.members_start_open_play
  );

  const handleToggle = (key: GroupOrganizerPermissionKey, scope: "organizer" | "member") => {
    const allowed = scope === "organizer" ? canEditOrganizerPermissions : canEditMemberPermissions;
    if (!allowed || saving) return;
    setStatusMessage(null);
    setPermissions((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hasChanges || saving || !canSave) return;

    setSaving(true);
    setStatusMessage(null);

    try {
      const result = await updateGroupPermissionsAction({
        groupId,
        permissions,
      });

      if (result.ok) {
        setCommittedPermissions({ ...permissions });
        setStatusMessage({ type: "success", text: "Permissions saved successfully." });
        onSaved?.(permissions);
        router.refresh();
      } else {
        setStatusMessage({ type: "error", text: result.error ?? "Failed to save permissions." });
      }
    } catch {
      setStatusMessage({ type: "error", text: "An error occurred while saving permissions." });
    } finally {
      setSaving(false);
    }
  };

  const renderPermissionRow = (def: PermissionDefinition) => {
    const isEnabled = permissions[def.key];
    const inputId = `permission-toggle-${def.key}`;

    const isRevisionRow = def.key === "members_revise_session";
    const windowHours = permissions.members_revise_session_window_hours;
    const windowPresetLabel =
      SESSION_REVISION_WINDOW_PRESETS.find((preset) => preset.value === windowHours)?.label ??
      (windowHours === null ? "No limit" : `${windowHours} hours`);

    return (
      <div
        key={def.key}
        className="p-3.5 rounded-xl border-2 border-ink bg-surface space-y-3"
      >
        <div className="flex items-start justify-between gap-4">
          <div className="space-y-1 min-w-0 flex-1">
            <label
              htmlFor={inputId}
              className="text-xs sm:text-sm font-bold text-ink block cursor-pointer select-none"
            >
              {def.label}
            </label>
            <p className="text-xs font-medium text-neutral-600 leading-snug">
              {def.description}
            </p>
          </div>

          <div className="shrink-0 pt-0.5">
            {(def.scope === "organizer" ? canEditOrganizerPermissions : canEditMemberPermissions) ? (
              <button
                type="button"
                id={inputId}
                role="switch"
                aria-checked={isEnabled}
                aria-label={def.label}
                data-testid={`permission-toggle-${def.key}`}
                onClick={() => handleToggle(def.key, def.scope)}
                disabled={saving}
                className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-ink transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-1 ${
                  isEnabled ? "bg-accent" : "bg-neutral-200"
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-4 w-4 transform rounded-full border border-ink bg-surface shadow-[1px_1px_0px_0px_var(--ink)] transition duration-200 ease-in-out ${
                    isEnabled ? "translate-x-6" : "translate-x-1"
                  }`}
                />
              </button>
            ) : (
              <span
                data-testid={`permission-status-${def.key}`}
                className={`inline-flex items-center px-2 py-0.5 rounded-md border-2 border-ink text-xs font-bold ${
                  isEnabled
                    ? "bg-accent text-ink"
                    : "bg-neutral-200 text-neutral-600"
                }`}
              >
                {isEnabled ? "Enabled" : "Disabled"}
              </span>
            )}
          </div>
        </div>

        {isRevisionRow && isEnabled && (
          <div className="pt-2.5 border-t border-neutral-200 flex items-center justify-between gap-3">
            <label
              htmlFor="permission-window-members_revise_session"
              className="text-xs font-bold text-ink"
            >
              Editing window after session ends
            </label>
            {canEditMemberPermissions ? (
              <select
                id="permission-window-members_revise_session"
                data-testid="permission-select-members_revise_session_window_hours"
                value={windowHours === null ? "unlimited" : String(windowHours)}
                disabled={saving}
                onChange={(e) => {
                  const raw = e.target.value;
                  setStatusMessage(null);
                  setPermissions((prev) => ({
                    ...prev,
                    members_revise_session_window_hours: raw === "unlimited" ? null : Number(raw),
                  }));
                }}
                className="rounded-lg border-2 border-ink bg-surface px-2.5 py-1 text-xs font-bold text-ink cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-ink"
              >
                {SESSION_REVISION_WINDOW_PRESETS.map((preset) => (
                  <option
                    key={preset.value === null ? "unlimited" : preset.value}
                    value={preset.value === null ? "unlimited" : String(preset.value)}
                  >
                    {preset.label}
                  </option>
                ))}
              </select>
            ) : (
              <span
                data-testid="permission-status-members_revise_session_window_hours"
                className="text-xs font-bold text-neutral-700"
              >
                {windowPresetLabel}
              </span>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <form onSubmit={handleSave} className="flex flex-col justify-between h-full space-y-6">
      <div className="space-y-5">
        {/* Unsaved changes notice */}
        {hasChanges && (
          <UnsavedChangesBanner>
            You have unsaved changes in Permissions.
          </UnsavedChangesBanner>
        )}

        {/* Status message */}
        {statusMessage && (
          <div
            role="alert"
            className={`p-3 rounded-xl border-2 border-black text-xs font-bold ${
              statusMessage.type === "success"
                ? "bg-accent text-black"
                : "bg-red-100 text-red-900"
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        {/* Read-only notice for non-host organizers */}
        {!isHost && (
          <div className="rounded-xl border border-neutral-300 bg-neutral-50 p-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-neutral-700">
              <LockIcon className="h-3.5 w-3.5 text-neutral-600 shrink-0" />
              <span>
                {canEditMemberPermissions
                  ? "Organizer permissions are managed by the group host. You can edit regular member permissions below."
                  : "Read-only view. These permissions are configured and managed by the group host."}
              </span>
            </div>
          </div>
        )}

        {/* Section 1: Organizer Permissions */}
        <section aria-labelledby="organizer-permissions-heading" className="space-y-2.5">
          <div className="space-y-0.5">
            <h3
              id="organizer-permissions-heading"
              className="font-display text-sm font-black uppercase tracking-wide text-black"
            >
              Organizer Permissions
            </h3>
            <p className="text-xs font-medium text-neutral-600">
              Actions available to assigned group organizers.
            </p>
          </div>
          <div className="space-y-2.5">
            {GROUP_ORGANIZER_PERMISSION_DEFINITIONS.map(renderPermissionRow)}
          </div>
        </section>

        {/* Section 2: Regular Member Permissions */}
        <section
          aria-labelledby="member-permissions-heading"
          className="space-y-2.5 pt-2 border-t-2 border-black/10"
        >
          <div className="space-y-0.5">
            <h3
              id="member-permissions-heading"
              className="font-display text-sm font-black uppercase tracking-wide text-black"
            >
              Regular Member Permissions
            </h3>
            <p className="text-xs font-medium text-neutral-600">
              Actions available to regular group members on the roster.
            </p>
          </div>
          <div className="space-y-2.5">
            {GROUP_MEMBER_PERMISSION_DEFINITIONS.map(renderPermissionRow)}
          </div>
        </section>
      </div>

      {/* Tab Save Button (Host, or Organizer with manage_member_permissions) */}
      {canSave && (
        <div className="pt-4 border-t-2 border-black/10 flex justify-end">
          <button
            type="submit"
            disabled={!hasChanges || saving}
            data-testid="save-permissions-button"
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl border-2 border-black bg-accent hover:bg-accent-hover text-black text-sm font-bold shadow-[3px_3px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 disabled:cursor-not-allowed transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
          >
            {saving ? "Saving Permissions…" : "Save Permissions"}
          </button>
        </div>
      )}
    </form>
  );
}
