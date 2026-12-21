import {
  type GroupOrganizerPermissions,
  type GroupOrganizerPermissionKey,
  DEFAULT_GROUP_ORGANIZER_PERMISSIONS,
} from "@/lib/domain/types";

export interface PermissionDefinition {
  key: GroupOrganizerPermissionKey;
  label: string;
  description: string;
  defaultValue: boolean;
  scope: "organizer" | "member";
}

export const GROUP_ORGANIZER_PERMISSION_DEFINITIONS: readonly PermissionDefinition[] = [
  {
    key: "edit_group_name",
    label: "Edit group name",
    description: "Allows organizers to change the group's display name.",
    defaultValue: true,
    scope: "organizer",
  },
  {
    key: "edit_group_privacy",
    label: "Edit group privacy",
    description: "Allows organizers to switch the group between public and private.",
    defaultValue: true,
    scope: "organizer",
  },
  {
    key: "manage_organizers",
    label: "Manage organizers",
    description: "Allows organizers to assign or remove other organizers.",
    defaultValue: false,
    scope: "organizer",
  },
  {
    key: "manage_member_permissions",
    label: "Manage member permissions",
    description: "Allows organizers to change regular member permissions.",
    defaultValue: false,
    scope: "organizer",
  },
  {
    key: "delete_group",
    label: "Delete group",
    description: "Allows organizers to permanently delete the group.",
    defaultValue: false,
    scope: "organizer",
  },
] as const;

export const GROUP_MEMBER_PERMISSION_DEFINITIONS: readonly PermissionDefinition[] = [
  {
    key: "members_start_open_play",
    label: "Start open play sessions",
    description: "Allows regular group members to start an open play session when no session is active.",
    defaultValue: false,
    scope: "member",
  },
  {
    key: "members_revise_session",
    label: "Revise completed sessions",
    description: "Allows regular group members to log, edit, and delete games in ended sessions.",
    defaultValue: false,
    scope: "member",
  },
] as const;

export const SESSION_REVISION_WINDOW_PRESETS: readonly { value: number | null; label: string }[] = [
  { value: 2, label: "2 hours" },
  { value: 6, label: "6 hours" },
  { value: 12, label: "12 hours" },
  { value: 24, label: "24 hours" },
  { value: 48, label: "48 hours" },
  { value: null, label: "No limit" },
] as const;

export function isWithinRevisionWindow(
  endedAt: Date | null | undefined,
  windowHours: number | null | undefined,
  now: Date,
): boolean {
  if (windowHours === null || windowHours === undefined) {
    return true;
  }
  if (!endedAt) {
    return false;
  }
  return now.getTime() - endedAt.getTime() <= windowHours * 60 * 60 * 1000;
}

export function parseGroupOrganizerPermissions(val: unknown): GroupOrganizerPermissions {
  if (!val) {
    return { ...DEFAULT_GROUP_ORGANIZER_PERMISSIONS };
  }
  const parsed = typeof val === "string" ? safeJsonParse(val) : val;
  if (!parsed || typeof parsed !== "object") {
    return { ...DEFAULT_GROUP_ORGANIZER_PERMISSIONS };
  }
  const obj = parsed as Record<string, unknown>;
  const rawWindow = obj.members_revise_session_window_hours;
  const parsedWindow =
    rawWindow === null
      ? null
      : typeof rawWindow === "number" && Number.isFinite(rawWindow) && rawWindow > 0
        ? Math.floor(rawWindow)
        : DEFAULT_GROUP_ORGANIZER_PERMISSIONS.members_revise_session_window_hours;
  return {
    edit_group_name:
      typeof obj.edit_group_name === "boolean"
        ? obj.edit_group_name
        : DEFAULT_GROUP_ORGANIZER_PERMISSIONS.edit_group_name,
    edit_group_privacy:
      typeof obj.edit_group_privacy === "boolean"
        ? obj.edit_group_privacy
        : DEFAULT_GROUP_ORGANIZER_PERMISSIONS.edit_group_privacy,
    manage_organizers:
      typeof obj.manage_organizers === "boolean"
        ? obj.manage_organizers
        : DEFAULT_GROUP_ORGANIZER_PERMISSIONS.manage_organizers,
    manage_member_permissions:
      typeof obj.manage_member_permissions === "boolean"
        ? obj.manage_member_permissions
        : DEFAULT_GROUP_ORGANIZER_PERMISSIONS.manage_member_permissions,
    delete_group:
      typeof obj.delete_group === "boolean"
        ? obj.delete_group
        : DEFAULT_GROUP_ORGANIZER_PERMISSIONS.delete_group,
    members_revise_session:
      typeof obj.members_revise_session === "boolean"
        ? obj.members_revise_session
        : DEFAULT_GROUP_ORGANIZER_PERMISSIONS.members_revise_session,
    members_revise_session_window_hours: parsedWindow,
    members_start_open_play:
      typeof obj.members_start_open_play === "boolean"
        ? obj.members_start_open_play
        : DEFAULT_GROUP_ORGANIZER_PERMISSIONS.members_start_open_play,
  };
}

function safeJsonParse(val: string): Record<string, unknown> {
  try {
    const res = JSON.parse(val);
    return typeof res === "object" && res !== null ? res : {};
  } catch {
    return {};
  }
}

export interface UserGroupPermissions {
  isHost: boolean;
  isOrganizer: boolean;
  canEditGroupName: boolean;
  canEditGroupPrivacy: boolean;
  canManageOrganizers: boolean;
  canManageMemberPermissions: boolean;
  canDeleteGroup: boolean;
  canManagePermissions: boolean;
  organizerPermissions: GroupOrganizerPermissions;
}

export function evaluateGroupPermissions({
  isHost,
  isOrganizer,
  permissions,
}: {
  isHost: boolean;
  isOrganizer: boolean;
  permissions?: GroupOrganizerPermissions | null;
}): UserGroupPermissions {
  const perms = parseGroupOrganizerPermissions(permissions);
  if (isHost) {
    return {
      isHost: true,
      isOrganizer: true,
      canEditGroupName: true,
      canEditGroupPrivacy: true,
      canManageOrganizers: true,
      canManageMemberPermissions: true,
      canDeleteGroup: true,
      canManagePermissions: true,
      organizerPermissions: perms,
    };
  }
  if (isOrganizer) {
    return {
      isHost: false,
      isOrganizer: true,
      canEditGroupName: perms.edit_group_name,
      canEditGroupPrivacy: perms.edit_group_privacy,
      canManageOrganizers: perms.manage_organizers,
      canManageMemberPermissions: perms.manage_member_permissions,
      canDeleteGroup: perms.delete_group,
      canManagePermissions: false,
      organizerPermissions: perms,
    };
  }
  return {
    isHost: false,
    isOrganizer: false,
    canEditGroupName: false,
    canEditGroupPrivacy: false,
    canManageOrganizers: false,
    canManageMemberPermissions: false,
    canDeleteGroup: false,
    canManagePermissions: false,
    organizerPermissions: perms,
  };
}

