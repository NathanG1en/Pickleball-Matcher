"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { leavePublicGroupAction } from "@/app/actions/player-account";
import { removeRecentGroup } from "@/lib/storage/recent-groups";
import { evaluateGroupPermissions } from "@/lib/auth/group-permissions";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { GearIcon, LogOutIcon, UserIcon, UsersIcon } from "@/components/ui/icons";
import { GroupSettingsModal, type GroupSettingsTabId } from "@/components/groups/group-settings/group-settings-modal";
import type {
  GroupOrganizerPermissions,
  GroupOrganizerRecord,
  PlayerRecord,
} from "@/lib/domain/types";

export interface GroupOptionsMenuProps {
  groupId: string;
  groupName: string;
  isPublic?: boolean;
  isHost?: boolean;
  isAccountOrganizer?: boolean;
  isOrganizer?: boolean;
  organizerPermissions?: GroupOrganizerPermissions | null;
  players?: readonly PlayerRecord[];
  organizers?: readonly GroupOrganizerRecord[];
  initialMenuOpen?: boolean;
  /** Shown in the leave confirmation while a session is running, e.g. "You're on Court 2 right now." */
  liveSessionWarning?: string | null;
}

export function GroupOptionsMenu({
  groupId,
  groupName,
  isPublic = false,
  isHost = false,
  isAccountOrganizer = false,
  isOrganizer = true,
  organizerPermissions,
  players = [],
  organizers = [],
  initialMenuOpen = false,
  liveSessionWarning = null,
}: GroupOptionsMenuProps) {
  const router = useRouter();

  const hasSettingsAccess = isOrganizer || isHost;
  const permissions = useMemo(
    () =>
      evaluateGroupPermissions({
        isHost,
        isOrganizer,
        permissions: organizerPermissions ?? undefined,
      }),
    [isHost, isOrganizer, organizerPermissions],
  );

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [settingsInitialTab, setSettingsInitialTab] = useState<GroupSettingsTabId>("general");

  const [menuOpen, setMenuOpen] = useState(initialMenuOpen);
  const [openUpward, setOpenUpward] = useState(false);

  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leavePending, setLeavePending] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const handleClickButton = () => {
    setMenuOpen((prev) => {
      const next = !prev;
      if (next && menuRef.current) {
        const rect = menuRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const menuHeight = hasSettingsAccess ? 220 : 120;
        setOpenUpward(spaceBelow < menuHeight + 16 && rect.top > menuHeight);
      }
      return next;
    });
  };

  const openSettings = (tab: GroupSettingsTabId) => {
    setMenuOpen(false);
    setSettingsInitialTab(tab);
    setShowSettingsModal(true);
  };

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [menuOpen]);

  const handleLeave = async () => {
    setLeavePending(true);
    setLeaveError(null);
    const result = await leavePublicGroupAction({ groupId });
    if (result.ok) {
      removeRecentGroup(groupId);
      router.replace("/players");
      router.refresh();
    } else {
      setLeaveError(result.error ?? "Unable to leave group.");
      setLeavePending(false);
    }
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={handleClickButton}
        aria-label="Group options"
        aria-expanded={menuOpen}
        className="flex h-7 w-7 sm:h-9 sm:w-9 cursor-pointer items-center justify-center rounded-lg sm:rounded-xl border-2 border-black bg-white text-sm sm:text-xl font-black leading-none shadow-[1px_1px_0px_0px_#000] sm:shadow-[2px_2px_0px_0px_#000] hover:bg-[#ccff00] active:translate-x-0.5 active:translate-y-0.5 transition-colors"
      >
        ···
      </button>

      {/* Group actions dropdown */}
      {menuOpen && (
        <div
          role="menu"
          aria-label="Group actions"
          className={`absolute right-0 ${
            openUpward ? "bottom-full mb-1.5 dropdown-animate-up" : "top-full mt-1.5 dropdown-animate"
          } z-40 w-[220px] max-w-[calc(100vw-32px)] rounded-[20px] border-[2.5px] border-black bg-[#FFFDF6] p-2 space-y-0.5 shadow-[4px_4px_0px_0px_#000]`}
        >
          {hasSettingsAccess && (
            <>
              <Link
                href={`/g/${groupId}/players`}
                role="menuitem"
                data-testid="group-roster-menu-item"
                onClick={() => setMenuOpen(false)}
                className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none"
              >
                <UserIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                <span>Manage Roster</span>
              </Link>
              {permissions.canManageOrganizers && (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="group-organizers-menu-item"
                  onClick={() => openSettings("organizers")}
                  className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none"
                >
                  <UsersIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                  <span>Organizers</span>
                </button>
              )}
              <button
                type="button"
                role="menuitem"
                data-testid="group-settings-menu-item"
                onClick={() => openSettings("general")}
                className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none"
              >
                <GearIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                <span>Settings</span>
              </button>
            </>
          )}

          {!isHost && (
            <>
              {hasSettingsAccess && <div className="my-1 border-t border-black/10" />}
              <button
                type="button"
                role="menuitem"
                data-testid="leave-group-menu-item"
                onClick={() => {
                  setMenuOpen(false);
                  setLeaveError(null);
                  setShowLeaveModal(true);
                }}
                className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-[#E32929] hover:bg-[#F0EEE7] active:bg-[#EAE5D9] transition-colors duration-150 cursor-pointer select-none"
              >
                <LogOutIcon className="w-[18px] h-[18px] shrink-0 text-[#E32929] stroke-2" />
                <span>Leave</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* Settings Modal for Host / Organizers */}
      {hasSettingsAccess && (
        <GroupSettingsModal
          isOpen={showSettingsModal}
          onClose={() => setShowSettingsModal(false)}
          groupId={groupId}
          initialGroupName={groupName}
          initialIsPublic={isPublic}
          isHost={isHost}
          isOrganizer={isOrganizer}
          isAccountOrganizer={isAccountOrganizer}
          organizerPermissions={organizerPermissions}
          players={players}
          organizers={organizers}
          initialTab={settingsInitialTab}
        />
      )}

      {/* Leave group confirmation dialog for members */}
      <ConfirmDialog
        isOpen={showLeaveModal}
        onClose={() => {
          if (!leavePending) {
            setLeaveError(null);
            setShowLeaveModal(false);
          }
        }}
        onConfirm={handleLeave}
        title="Leave Group"
        description={
          <div className="space-y-3">
            <p>
              Are you sure you want to leave {groupName ? `"${groupName}"` : "this group"}?
            </p>
            {liveSessionWarning && (
              <p data-testid="leave-group-live-warning" className="rounded-lg border-2 border-black bg-[#fde047] p-2.5 text-xs font-bold text-black">
                {liveSessionWarning} Heading home for the night? Use &ldquo;I&apos;m leaving after this round&rdquo; on the session page instead. Leaving the group takes you off its roster.
              </p>
            )}
            {leaveError && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-red-100 border border-red-500 text-red-800 text-xs font-bold"
              >
                {leaveError}
              </div>
            )}
          </div>
        }
        confirmText={leavePending ? "Leaving…" : "Leave"}
        cancelText="Cancel"
        confirmVariant="danger"
        disabled={leavePending}
        confirmDataTestId="confirm-leave-group-button"
      />
    </div>
  );
}
