"use client";

import { useState } from "react";
import { useOptionsMenu } from "@/components/ui/use-options-menu";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { clearGuestSessionAction, leavePublicGroupAction } from "@/app/actions/player-account";
import { removeRecentGroup } from "@/lib/storage/recent-groups";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { GearIcon, LogOutIcon } from "@/components/ui/icons";
import { GroupSettingsModal } from "@/components/groups/group-settings/group-settings-modal";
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
  isGuest?: boolean;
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
  isGuest = false,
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

  const [showSettingsModal, setShowSettingsModal] = useState(false);

  const { menuOpen, setMenuOpen, openUpward, menuRef, toggleMenu } = useOptionsMenu(120, initialMenuOpen);

  const [showLeaveModal, setShowLeaveModal] = useState(false);
  const [leavePending, setLeavePending] = useState(false);
  const [leaveError, setLeaveError] = useState<string | null>(null);
  const [switchingGuest, setSwitchingGuest] = useState(false);
  const handleClickMemberMenu = () => toggleMenu();

  const handleSwitchGuest = async () => {
    setSwitchingGuest(true);
    const result = await clearGuestSessionAction({ groupId });
    if (result.ok) {
      setMenuOpen(false);
      router.replace(`/g/${groupId}/join`);
      router.refresh();
      return;
    }
    setSwitchingGuest(false);
  };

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
      {hasSettingsAccess ? (
        <button
          type="button"
          onClick={() => setShowSettingsModal(true)}
          aria-label="Group settings"
          data-testid="group-settings-button"
          data-tour="group-options-btn"
          className="inline-flex h-11 w-11 sm:w-auto sm:px-3.5 cursor-pointer items-center justify-center gap-1.5 rounded-xl border-2 border-black bg-white text-sm font-black leading-none text-black shadow-[2px_2px_0px_0px_#000] hover:bg-accent active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow]"
        >
          <GearIcon className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Settings</span>
        </button>
      ) : (
        <>
          <button
            type="button"
            onClick={handleClickMemberMenu}
            aria-label="Group options"
            aria-expanded={menuOpen}
            data-tour="group-options-btn"
            className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl border-2 border-black bg-white text-xl font-black leading-none text-black shadow-[2px_2px_0px_0px_#000] hover:bg-accent active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] select-none transition-[transform,background-color,box-shadow]"
          >
            ···
          </button>

          {/* Member / Guest actions dropdown */}
          {menuOpen && !isHost && (
            <div
              role="menu"
              aria-label="Group actions"
              className={`absolute right-0 ${
                openUpward ? "bottom-full mb-1.5 dropdown-animate-up" : "top-full mt-1.5 dropdown-animate"
              } z-40 w-[220px] max-w-[calc(100vw-32px)] rounded-[20px] border-[2.5px] border-black bg-white p-2 space-y-0.5`}
            >
              {isGuest ? (
                <>
                  <button
                    type="button"
                    role="menuitem"
                    data-testid="switch-guest-menu-item"
                    disabled={switchingGuest}
                    onClick={handleSwitchGuest}
                    className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-menu-hover active:bg-menu-active disabled:opacity-50 transition-colors duration-150 cursor-pointer select-none"
                  >
                    <LogOutIcon className="w-[18px] h-[18px] shrink-0 text-black stroke-2" />
                    <span>{switchingGuest ? "Switching…" : "Switch guest"}</span>
                  </button>
                  <Link
                    role="menuitem"
                    href={`/player-login?next=${encodeURIComponent(`/g/${groupId}`)}`}
                    onClick={() => setMenuOpen(false)}
                    className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-black hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
                  >
                    <span>Sign in</span>
                  </Link>
                </>
              ) : (
                <button
                  type="button"
                  role="menuitem"
                  data-testid="leave-group-menu-item"
                  onClick={() => {
                    setMenuOpen(false);
                    setLeaveError(null);
                    setShowLeaveModal(true);
                  }}
                  className="flex w-full min-h-[44px] items-center gap-3 rounded-xl px-3 py-2 text-left text-[15px] font-semibold text-danger-text hover:bg-menu-hover active:bg-menu-active transition-colors duration-150 cursor-pointer select-none"
                >
                  <LogOutIcon className="w-[18px] h-[18px] shrink-0 text-danger-text stroke-2" />
                  <span>Leave</span>
                </button>
              )}
            </div>
          )}
        </>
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
          onLeaveGroup={
            !isHost
              ? () => {
                  setShowSettingsModal(false);
                  setLeaveError(null);
                  setShowLeaveModal(true);
                }
              : undefined
          }
        />
      )}

      {/* Leave group confirmation dialog for members and non-host organizers */}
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
              <p data-testid="leave-group-live-warning" className="rounded-lg border-2 border-black bg-warning p-2.5 text-xs font-bold text-black">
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
