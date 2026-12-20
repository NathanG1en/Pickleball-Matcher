"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useDialogFocusTrap } from "@/components/ui/use-dialog-focus-trap";
import type {
  GroupOrganizerRecord,
  GroupOrganizerPermissions,
  PlayerRecord,
} from "@/lib/domain/types";
import { evaluateGroupPermissions } from "@/lib/auth/group-permissions";
import { GearIcon, XIcon } from "@/components/ui/icons";
import { GeneralTab } from "./general-tab";
import { OrganizersTab } from "./organizers-tab";
import { PermissionsTab } from "./permissions-tab";
import { DangerZoneTab } from "./danger-zone-tab";

export type GroupSettingsTabId = "general" | "organizers" | "permissions" | "danger";

export interface GroupSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  groupId: string;
  initialGroupName: string;
  initialIsPublic: boolean;
  isHost: boolean;
  isOrganizer: boolean;
  isAccountOrganizer?: boolean;
  organizerPermissions?: GroupOrganizerPermissions | null;
  players: readonly PlayerRecord[];
  organizers: readonly GroupOrganizerRecord[];
  initialTab?: GroupSettingsTabId;
  onLeaveGroup?: () => void;
}

export function GroupSettingsModal({
  isOpen,
  onClose,
  groupId,
  initialGroupName,
  initialIsPublic,
  isHost,
  isOrganizer,
  isAccountOrganizer = false,
  organizerPermissions: rawPermissions,
  players,
  organizers,
  initialTab = "general",
  onLeaveGroup,
}: GroupSettingsModalProps) {
  const generatedId = useId();
  const titleId = `${generatedId}-title`;

  // Dynamic state for live title and privacy in case General tab saves
  const [currentName, setCurrentName] = useState(initialGroupName);
  const [currentIsPublic, setCurrentIsPublic] = useState(initialIsPublic);
  const [currentPermissions, setCurrentPermissions] = useState<GroupOrganizerPermissions | undefined>(
    rawPermissions ?? undefined,
  );

  // Evaluate user's active permissions
  const permissions = useMemo(() => {
    return evaluateGroupPermissions({
      isHost,
      isOrganizer,
      permissions: currentPermissions,
    });
  }, [isHost, isOrganizer, currentPermissions]);

  // Determine which tabs are accessible
  const availableTabs = useMemo(() => {
    const tabs: { id: GroupSettingsTabId; label: string }[] = [];

    // General tab: accessible if host or organizer
    tabs.push({ id: "general", label: "General" });

    // Organizers tab: host always, organizer only if manage_organizers is enabled
    if (permissions.canManageOrganizers) {
      tabs.push({ id: "organizers", label: "Organizers" });
    }

    // Permissions tab: accessible by host and organizers (read-only for organizers)
    tabs.push({ id: "permissions", label: "Permissions" });

    // Danger tab: accessible if delete_group is enabled, host, or non-host organizer can leave
    if (permissions.canDeleteGroup || onLeaveGroup) {
      tabs.push({ id: "danger", label: "Danger" });
    }

    return tabs;
  }, [permissions, onLeaveGroup]);

  const [selectedTab, setSelectedTab] = useState<GroupSettingsTabId>(initialTab);
  const [prevOpen, setPrevOpen] = useState(isOpen);
  if (isOpen && !prevOpen) {
    setPrevOpen(true);
    setSelectedTab(initialTab);
  } else if (!isOpen && prevOpen) {
    setPrevOpen(false);
  }
  const activeTab = availableTabs.some((t) => t.id === selectedTab)
    ? selectedTab
    : availableTabs[0]?.id ?? "general";
  const setActiveTab = setSelectedTab;

  // Handle escape key
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, isOpen);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative flex flex-col w-full max-w-lg max-h-[88vh] rounded-2xl border-[3px] border-black bg-[#FFFDF7] text-black overflow-hidden focus:outline-none"
      >
        {/* Fixed Header & Underline Tabs */}
        <div className="pt-5 px-5 pb-0 shrink-0 bg-[#FFFDF7]">
          <div className="flex items-center justify-between gap-3 pb-3">
            <h2
              id={titleId}
              className="min-w-0 font-display text-xl sm:text-2xl font-black uppercase tracking-tight text-[#111111] flex items-center gap-2"
            >
              <GearIcon className="h-5 w-5 text-[#111111] shrink-0" />
              <span className="truncate">Group Settings</span>
            </h2>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close settings dialog"
              className="inline-flex shrink-0 items-center gap-1 text-neutral-600 hover:text-black hover:bg-neutral-100 active:bg-neutral-200 font-bold text-sm px-2.5 py-1 -mr-1.5 rounded-xl transition-colors cursor-pointer"
            >
              <XIcon className="h-4 w-4" />
              <span>Close</span>
            </button>
          </div>

          <div
            role="tablist"
            aria-label="Group settings sections"
            className={`grid ${
              availableTabs.length === 4
                ? "grid-cols-4"
                : availableTabs.length === 3
                  ? "grid-cols-3"
                  : "grid-cols-2"
            } border-b border-[#E5E5E0] -mx-5 px-2`}
          >
            {availableTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              const isDanger = tab.id === "danger";

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  id={`settings-tab-${tab.id}`}
                  aria-selected={isActive}
                  aria-controls={`settings-tabpanel-${tab.id}`}
                  onClick={() => setActiveTab(tab.id)}
                  data-testid={`settings-tab-${tab.id}`}
                  className={`py-2.5 px-1 text-center text-xs sm:text-sm border-b-[3px] -mb-[1px] transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? isDanger
                        ? "border-[#E32929] text-[#E32929] font-black"
                        : "border-[#111111] text-[#111111] font-black"
                      : isDanger
                        ? "border-transparent text-red-700/80 font-bold hover:text-[#E32929]"
                        : "border-transparent text-neutral-500 font-bold hover:text-[#111111]"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-7">
          {/* General Tab */}
          <div
            role="tabpanel"
            id="settings-tabpanel-general"
            aria-labelledby="settings-tab-general"
            className={activeTab === "general" ? "block" : "hidden"}
          >
            <GeneralTab
              groupId={groupId}
              initialName={currentName}
              initialIsPublic={currentIsPublic}
              canEditGroupName={permissions.canEditGroupName}
              canEditGroupPrivacy={permissions.canEditGroupPrivacy}
              onSaved={(newName, newIsPublic) => {
                setCurrentName(newName);
                setCurrentIsPublic(newIsPublic);
              }}
            />
          </div>

          {/* Organizers Tab */}
          {permissions.canManageOrganizers && (
            <div
              role="tabpanel"
              id="settings-tabpanel-organizers"
              aria-labelledby="settings-tab-organizers"
              className={activeTab === "organizers" ? "block" : "hidden"}
            >
              <OrganizersTab
                groupId={groupId}
                canManageOrganizers={permissions.canManageOrganizers}
                players={players}
                organizers={organizers}
              />
            </div>
          )}

          {/* Permissions Tab */}
          <div
            role="tabpanel"
            id="settings-tabpanel-permissions"
            aria-labelledby="settings-tab-permissions"
            className={activeTab === "permissions" ? "block" : "hidden"}
          >
            <PermissionsTab
              groupId={groupId}
              isHost={isHost}
              initialPermissions={currentPermissions}
              onSaved={(newPerms) => {
                setCurrentPermissions(newPerms);
              }}
            />
          </div>

          {/* Danger Zone Tab */}
          {(permissions.canDeleteGroup || onLeaveGroup) && (
            <div
              role="tabpanel"
              id="settings-tabpanel-danger"
              aria-labelledby="settings-tab-danger"
              className={activeTab === "danger" ? "block" : "hidden"}
            >
              <DangerZoneTab
                groupId={groupId}
                groupName={currentName}
                canDeleteGroup={permissions.canDeleteGroup}
                isAccountOrganizer={isAccountOrganizer}
                onLeaveGroup={onLeaveGroup}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
