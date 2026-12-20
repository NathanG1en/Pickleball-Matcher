"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  checkUsernameAvailabilityAction,
  leavePublicGroupAction,
  playerLogoutAction,
  updatePlayerProfileAction,
  updatePlayerUsernameAction,
} from "@/app/actions/player-account";
import { updatePlayerPrivacyAction } from "@/app/actions/players";
import { clearRecentGroups, removeRecentGroup } from "@/lib/storage/recent-groups";
import { eloToDupr, formatDupr, getSkillTier } from "@/lib/domain/rating-display";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Toast } from "@/components/ui/toast";
import { CustomDropdown } from "@/components/ui/custom-dropdown";
import { LockIcon, GlobeIcon, InfoIcon, UsersIcon, PencilIcon } from "@/components/ui/icons";
import { useTooltipPosition } from "@/components/ui/use-tooltip-position";
import { AccountOptionsMenu } from "@/components/players/account-options-menu";
import { AvatarContent } from "@/components/players/avatar-content";
import { AvatarPickerSheet } from "@/components/players/avatar-picker-sheet";
import { getAvatarBgClass } from "@/lib/domain/avatar";
import {
  PORTION_CONFIGS,
  UserSettingsModal,
  VISIBILITY_LEVEL_OPTIONS,
} from "@/components/players/user-settings-modal";
import type { ProfileVisibilitySettings } from "@/lib/domain/types";
import { parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";

export { AccountOptionsMenu, PORTION_CONFIGS, UserSettingsModal, VISIBILITY_LEVEL_OPTIONS };


export function PlayerProfileHeader({
  backButton,
  initialName,
  initialUsername,
  initialGender,
  initialEmail,
  initialEmailVerified,
  hasPassword = true,
  initialRating,
  currentRating,
  rating,
  initialIsPublic = true,
  initialVisibilitySettings,
  initialAvatarColor = null,
  initialAvatarIcon = null,
  initialEditing = false,
  initialSettingsModalOpen = false,
  initialSettingsTab = "account",
  initialOpenDrawers = {},
}: {
  backButton?: React.ReactNode;
  initialName: string;
  initialUsername: string;
  initialGender?: "male" | "female" | null;
  initialEmail?: string | null;
  initialEmailVerified?: boolean;
  hasPassword?: boolean;
  skillLevel?: string;
  initialRating?: number;
  currentRating?: number;
  rating?: number;
  initialIsPublic?: boolean;
  initialVisibilitySettings?: ProfileVisibilitySettings;
  initialAvatarColor?: string | null;
  initialAvatarIcon?: string | null;
  initialEditing?: boolean;
  initialPrivacySectionOpen?: boolean;
  initialSettingsModalOpen?: boolean;
  initialSettingsTab?: "account" | "privacy";
  initialOpenDrawers?: Record<string, boolean>;
}) {
  const displayRating = currentRating ?? rating ?? initialRating ?? 1000;
  const router = useRouter();

  const [isEditing, setIsEditing] = useState(initialEditing);
  const [isSettingsOpen, setIsSettingsOpen] = useState(initialSettingsModalOpen);
  const [isAvatarPickerOpen, setIsAvatarPickerOpen] = useState(false);
  const [name, setName] = useState(initialName);
  const [username, setUsername] = useState(initialUsername);
  const [gender, setGender] = useState<"male" | "female" | null | undefined>(initialGender);
  const [avatarColor, setAvatarColor] = useState<string | null>(initialAvatarColor);
  const [avatarIcon, setAvatarIcon] = useState<string | null>(initialAvatarIcon);
  const [email, setEmail] = useState(initialEmail ?? "");
  const [emailVerified, setEmailVerified] = useState(initialEmailVerified ?? false);
  const [isPublic, setIsPublic] = useState(initialIsPublic);
  const [visibilitySettings, setVisibilitySettings] = useState<ProfileVisibilitySettings>(
    () => parseProfileVisibilitySettings(initialVisibilitySettings, initialIsPublic),
  );

  // Edit form state
  const [nameInput, setNameInput] = useState(initialName);
  const [usernameInput, setUsernameInput] = useState(initialUsername);
  const [genderInput, setGenderInput] = useState<"male" | "female">(
    initialGender === "female" ? "female" : "male",
  );

  const [availability, setAvailability] = useState<{ query: string; available: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showDiscardConfirm, setShowDiscardConfirm] = useState(false);

  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [showPrivacyTooltip, setShowPrivacyTooltip] = useState(false);
  const {
    triggerRef: privacyTriggerRef,
    tooltipRef: privacyTooltipRef,
    style: privacyTooltipStyle,
  } = useTooltipPosition(showPrivacyTooltip, () => setShowPrivacyTooltip(false));

  const cleanUsernameInput = usernameInput.replace(/^@/, "").trim().toLowerCase();
  const isUsernameTaken =
    isEditing &&
    Boolean(cleanUsernameInput) &&
    cleanUsernameInput !== username.toLowerCase() &&
    availability?.query === cleanUsernameInput &&
    !availability.available;

  useEffect(() => {
    if (!isEditing) return;
    const clean = usernameInput.replace(/^@/, "").trim().toLowerCase();
    if (!clean || clean === username.toLowerCase()) {
      return;
    }
    let cancelled = false;
    checkUsernameAvailabilityAction(clean)
      .then((result) => {
        if (!cancelled) {
          setAvailability({ query: clean, available: result.available });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAvailability({ query: clean, available: true });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [usernameInput, isEditing, username]);

  const handleEnterEditMode = () => {
    setNameInput(name);
    setUsernameInput(username);
    setGenderInput(gender === "female" ? "female" : "male");
    setSaveError(null);
    setAvailability(null);
    setIsEditing(true);
  };

  const trimmedName = nameInput.trim();
  const hasProfileChanges =
    trimmedName !== name.trim() ||
    cleanUsernameInput !== username.toLowerCase() ||
    genderInput !== (gender ?? "male");

  const isFormValid =
    Boolean(trimmedName) &&
    trimmedName.length <= 80 &&
    Boolean(cleanUsernameInput) &&
    cleanUsernameInput.length >= 3 &&
    cleanUsernameInput.length <= 24 &&
    /^[A-Za-z0-9_]+$/.test(cleanUsernameInput) &&
    !isUsernameTaken;

  const handleCancelClick = () => {
    if (hasProfileChanges) {
      setShowDiscardConfirm(true);
    } else {
      handleDiscard();
    }
  };

  const handleDiscard = () => {
    setNameInput(name);
    setUsernameInput(username);
    setGenderInput(gender === "female" ? "female" : "male");
    setSaveError(null);
    setAvailability(null);
    setShowDiscardConfirm(false);
    setIsEditing(false);
  };

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (saving || !hasProfileChanges) return;

    if (!trimmedName) {
      setSaveError("Display name is required.");
      return;
    }

    if (
      !cleanUsernameInput ||
      cleanUsernameInput.length < 3 ||
      cleanUsernameInput.length > 24 ||
      !/^[A-Za-z0-9_]+$/.test(cleanUsernameInput)
    ) {
      setSaveError("Username must be 3 to 24 letters, numbers, or underscores.");
      return;
    }

    if (isUsernameTaken) {
      setSaveError("That username is already taken.");
      return;
    }

    setSaving(true);
    setSaveError(null);

    try {
      const nameChanged = trimmedName !== name;
      const genderChanged = genderInput !== gender;
      if (nameChanged || genderChanged) {
        const profileRes = await updatePlayerProfileAction({
          name: trimmedName,
          gender: genderInput,
        });
        if (!profileRes.ok) {
          setSaveError(profileRes.error ?? "Failed to update profile.");
          setSaving(false);
          return;
        }
      }

      const usernameChanged = cleanUsernameInput !== username.toLowerCase();
      if (usernameChanged) {
        const usernameRes = await updatePlayerUsernameAction({ username: cleanUsernameInput });
        if (!usernameRes.ok) {
          setSaveError(usernameRes.error ?? "Failed to update username.");
          if (usernameRes.error?.toLowerCase().includes("taken")) {
            setAvailability({ query: cleanUsernameInput, available: false });
          }
          setSaving(false);
          return;
        }
      }

      setName(trimmedName);
      setUsername(cleanUsernameInput);
      setGender(genderInput);
      setIsEditing(false);
      setToastMessage("Profile updated successfully");
      if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = setTimeout(() => {
        setToastMessage(null);
        toastTimeoutRef.current = null;
      }, 3000);

      if (usernameChanged && typeof window !== "undefined") {
        const currentPath = window.location.pathname;
        if (currentPath.includes("/players/")) {
          router.replace(`/players/${encodeURIComponent(cleanUsernameInput)}`);
        } else {
          router.refresh();
        }
      } else {
        router.refresh();
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Failed to update profile.");
    } finally {
      setSaving(false);
    }
  };

  const avatarBgClass = getAvatarBgClass(name, avatarColor);

  return (
    <div data-tour="profile-header" className="min-w-0 flex-1 space-y-3">
      {/* Top Header Bar: Avatar/Back Button & Actions */}
      <div className="mb-3 flex items-center justify-between gap-3">
        <div className="min-w-0">
          {backButton ?? (
            <div className="relative inline-block shrink-0">
              <div
                aria-hidden="true"
                data-testid="profile-avatar"
                className={`w-14 h-14 rounded-full border-2 border-black ${avatarBgClass} text-black font-display text-xl font-black flex items-center justify-center select-none`}
              >
                <AvatarContent
                  name={name}
                  avatarIcon={avatarIcon}
                  iconClassName="w-6 h-6 text-black"
                  fallbackText="P"
                />
              </div>
              <button
                type="button"
                onClick={() => setIsAvatarPickerOpen(true)}
                aria-label="Customize avatar"
                data-testid="edit-avatar-button"
                className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full border-2 border-black bg-white text-black flex items-center justify-center shadow-[1.5px_1.5px_0px_0px_#000] hover:bg-[#ccff00] active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer before:absolute before:-inset-2.5 before:content-['']"
              >
                <PencilIcon className="w-3 h-3 text-black" />
              </button>
            </div>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {isEditing ? (
            <>
              <button
                type="button"
                onClick={handleCancelClick}
                disabled={saving}
                data-testid="cancel-edit-profile-button"
                className="rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 cursor-pointer disabled:opacity-60"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving || !isFormValid || !hasProfileChanges}
                data-testid="save-profile-button"
                className="rounded-xl border-2 border-black bg-[#ccff00] px-3 py-2 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-[#b8eb00] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer disabled:bg-neutral-200 disabled:text-neutral-500 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:bg-neutral-200 disabled:hover:text-neutral-500 disabled:active:translate-x-0 disabled:active:translate-y-0"
              >
                {saving ? "Saving…" : "Save Changes"}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={handleEnterEditMode}
                data-testid="edit-profile-button"
                className="rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-[#fde047] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer"
              >
                Edit Profile
              </button>
              <AccountOptionsMenu onOpenSettings={() => setIsSettingsOpen(true)} />
            </>
          )}
        </div>
      </div>

      {isEditing ? (
        /* Edit Mode View */
        <form onSubmit={handleSave} className="space-y-4 pt-1">
          <div className="flex items-center justify-between border-b-2 border-neutral-200 pb-2">
            <span className="text-xs font-bold text-neutral-600">
              General Information
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* Display Name */}
            <div className="space-y-1">
              <label
                htmlFor="profile-name-input"
                className="block text-xs font-bold text-neutral-700"
              >
                Display Name
              </label>
              <input
                id="profile-name-input"
                aria-label="Display name"
                required
                maxLength={80}
                value={nameInput}
                onChange={(event) => setNameInput(event.target.value)}
                className="w-full rounded-xl border-2 border-black bg-white px-3 py-2 text-base font-bold text-black focus:outline-none focus:ring-2 focus:ring-black"
                autoFocus
              />
            </div>

            {/* Username */}
            <div className="space-y-1">
              <label
                htmlFor="profile-username-input"
                className="block text-xs font-bold text-neutral-700"
              >
                Username
              </label>
              <div className="relative w-full">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-bold text-neutral-600">
                  @
                </span>
                <input
                  id="profile-username-input"
                  aria-label="Username"
                  required
                  minLength={3}
                  maxLength={24}
                  value={usernameInput}
                  onChange={(event) => {
                    const val = event.target.value.replace(/^@/, "");
                    setUsernameInput(val);
                  }}
                  aria-invalid={isUsernameTaken}
                  className={`w-full rounded-xl pl-7 pr-3 py-2 text-base font-bold focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20 ${
                    isUsernameTaken
                      ? "border-2 border-red-600 bg-red-50 text-red-900"
                      : "border-2 border-black bg-white text-black focus:ring-2 focus:ring-black"
                  }`}
                />
              </div>
              {isUsernameTaken && (
                <p role="alert" className="text-xs font-bold text-red-600">
                  username taken
                </p>
              )}
            </div>

            {/* Gender */}
            <div className="space-y-1 sm:col-span-2 sm:max-w-[calc(50%-0.5rem)]">
              <label
                htmlFor="profile-gender-input"
                className="block text-xs font-bold text-neutral-700"
              >
                Gender
              </label>
              <CustomDropdown
                id="profile-gender-input"
                ariaLabel="Gender"
                value={genderInput}
                onChange={(val) => setGenderInput(val as "male" | "female")}
                options={[
                  { value: "male", label: "Male" },
                  { value: "female", label: "Female" },
                ]}
                sizeVariant="sm"
              />
            </div>
          </div>

          {saveError && (
            <div
              role="alert"
              className="p-2.5 rounded-lg bg-red-100 border border-red-500 text-red-800 text-xs font-bold"
            >
              {saveError}
            </div>
          )}

          <div className="pt-2 border-t-2 border-neutral-100">
            <p className="text-xs font-bold text-neutral-600">
              {getSkillTier(eloToDupr(displayRating)).name} · current rating {formatDupr(displayRating)}
            </p>
          </div>
        </form>
      ) : (
        /* View Mode */
        <div className="space-y-3">
          <div className="space-y-1.5">
            <h1 className="font-display text-3xl sm:text-4xl font-black truncate text-black leading-none">
              {name}
            </h1>

            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm font-bold text-neutral-700">@{username}</span>
              {gender && (
                <>
                  <span aria-hidden="true" className="text-neutral-500 font-bold">·</span>
                  <span className="text-sm font-bold text-neutral-700">
                    {gender === "male" ? "Male" : "Female"}
                  </span>
                </>
              )}
              <div className="inline-flex items-center gap-1.5 shrink-0">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border-2 border-black ${
                    visibilitySettings.profile === "everyone"
                      ? "bg-white"
                      : visibilitySettings.profile === "group_members"
                      ? "bg-[#e0e7ff]"
                      : "bg-neutral-200"
                  } px-2.5 py-0.5 text-xs font-bold text-black`}
                >
                  {visibilitySettings.profile === "everyone" ? (
                    <>
                      <GlobeIcon className="h-3 w-3 shrink-0" />
                      <span>Everyone</span>
                    </>
                  ) : visibilitySettings.profile === "group_members" ? (
                    <>
                      <UsersIcon className="h-3 w-3 shrink-0" />
                      <span>Group Members Only</span>
                    </>
                  ) : (
                    <>
                      <LockIcon className="h-3 w-3 shrink-0" />
                      <span>Only You</span>
                    </>
                  )}
                </span>

                <div
                  className="relative inline-flex items-center"
                  onMouseEnter={() => setShowPrivacyTooltip(true)}
                  onMouseLeave={() => setShowPrivacyTooltip(false)}
                >
                  <button
                    ref={privacyTriggerRef}
                    type="button"
                    onClick={() => setShowPrivacyTooltip((prev) => !prev)}
                    onFocus={() => setShowPrivacyTooltip(true)}
                    onBlur={() => setShowPrivacyTooltip(false)}
                    aria-label="Account visibility details"
                    title="Account visibility details"
                    className="relative inline-flex h-4 w-4 items-center justify-center rounded-full border border-black/40 bg-neutral-100 text-neutral-700 hover:bg-neutral-200 hover:text-black transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer before:absolute before:-inset-3.5 before:content-['']"
                  >
                    <InfoIcon className="h-2.5 w-2.5" />
                  </button>

                  {showPrivacyTooltip && (
                    <>
                      <div
                        className="fixed inset-0 z-40 sm:hidden"
                        onClick={() => setShowPrivacyTooltip(false)}
                        aria-hidden="true"
                      />
                      <div
                        ref={privacyTooltipRef}
                        role="tooltip"
                        style={privacyTooltipStyle}
                        className="absolute left-0 sm:left-7 top-7 sm:top-1/2 sm:-translate-y-1/2 z-50 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl border-2 border-black bg-white p-3 text-left text-black tooltip-animate"
                      >
                        <div className="space-y-1.5 text-xs">
                          <p className="font-bold leading-snug">
                            <span className="font-bold text-black">Everyone:</span>{" "}
                            <span className="text-neutral-700">
                              Your profile is discoverable in player search and viewable by everyone.
                            </span>
                          </p>
                          <p className="font-bold leading-snug">
                            <span className="font-bold text-black">Group Members:</span>{" "}
                            <span className="text-neutral-700">
                              Your profile is only viewable by athletes who share a group with you.
                            </span>
                          </p>
                          <p className="font-bold leading-snug">
                            <span className="font-bold text-black">Only You:</span>{" "}
                            <span className="text-neutral-700">
                              Your profile is private; stats are hidden from public search.
                            </span>
                          </p>
                        </div>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t-2 border-black/15 flex items-center justify-between gap-3">
            <div>
              <span className="block text-[11px] font-bold uppercase tracking-wide text-neutral-600">
                Skill Tier
              </span>
              <span className="text-sm sm:text-base font-black text-black">
                {getSkillTier(eloToDupr(displayRating)).name}
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[11px] font-bold uppercase tracking-wide text-neutral-600">
                Rating
              </span>
              <span className="rounded-full border-2 border-black bg-[#ccff00] px-3 py-0.5 font-mono text-sm sm:text-base font-black text-black">
                {formatDupr(displayRating)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Discard confirmation dialog */}
      <ConfirmDialog
        isOpen={showDiscardConfirm}
        onClose={() => setShowDiscardConfirm(false)}
        onConfirm={handleDiscard}
        title="Discard Changes?"
        description="You have unsaved changes to your profile. Are you sure you want to discard them?"
        confirmText="Discard"
        cancelText="Keep Editing"
        confirmVariant="danger"
        confirmDataTestId="confirm-discard-button"
      />

      {/* User Settings Modal */}
      <UserSettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        initialTab={initialSettingsTab}
        initialEmail={email}
        initialEmailVerified={emailVerified}
        hasPassword={hasPassword}
        initialVisibilitySettings={visibilitySettings}
        initialIsPublic={isPublic}
        initialOpenDrawers={initialOpenDrawers}
        onProfilePrivacyUpdated={(newSettings, newIsPublic) => {
          setVisibilitySettings(newSettings);
          setIsPublic(newIsPublic);
        }}
        onEmailUpdated={(newEmail) => {
          setEmail(newEmail);
          setEmailVerified(false);
        }}
        onEmailVerified={() => setEmailVerified(true)}
      />

      {isAvatarPickerOpen && (
        <AvatarPickerSheet
          isOpen={true}
          onClose={() => setIsAvatarPickerOpen(false)}
          name={name}
          currentAvatarColor={avatarColor}
          currentAvatarIcon={avatarIcon}
          onSaved={(newColor, newIcon) => {
            setAvatarColor(newColor);
            setAvatarIcon(newIcon);
            setToastMessage("Avatar updated");
            if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
            toastTimeoutRef.current = setTimeout(() => {
              setToastMessage(null);
              toastTimeoutRef.current = null;
            }, 3000);
            router.refresh();
          }}
        />
      )}

      {/* Success Toast */}
      {toastMessage && (
        <Toast
          role="status"
          onDismiss={() => {
            if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
            setToastMessage(null);
          }}
        >
          <span>{toastMessage}</span>
        </Toast>
      )}
    </div>
  );
}

export function PlayerVisibilityControl({
  initialIsPublic = true,
}: {
  initialIsPublic?: boolean;
}) {
  const router = useRouter();
  const [isPublic, setIsPublic] = useState(initialIsPublic);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showTooltip, setShowTooltip] = useState(false);
  const { triggerRef, tooltipRef, style } = useTooltipPosition(showTooltip, () => setShowTooltip(false));

  const toggle = async () => {
    if (pending) return;
    setPending(true);
    setError(null);
    setToast(null);
    const nextVal = !isPublic;
    const res = await updatePlayerPrivacyAction({ isPublic: nextVal });
    if (res.ok) {
      setIsPublic(nextVal);
      setToast(nextVal ? "Profile is now Public" : "Profile is now Private");
      router.refresh();
      if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
      toastTimeoutRef.current = setTimeout(() => {
        setToast(null);
        toastTimeoutRef.current = null;
      }, 3000);
    } else {
      setError(res.error ?? "Failed to update visibility.");
    }
    setPending(false);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={toggle}
          disabled={pending}
          aria-label={`Account visibility: currently ${isPublic ? "Everyone" : "Only You"}. Click to switch.`}
          title={isPublic ? "Click to switch to Only You" : "Click to switch to Everyone"}
          className="inline-flex items-center gap-1.5 rounded-full border-2 border-black bg-[#ccff00] px-2.5 py-0.5 text-xs font-bold text-black shadow-[1.5px_1.5px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer hover:bg-[#bbf000] active:translate-x-0.5 active:translate-y-0.5 disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200"
        >
          {pending ? (
            <span>Saving…</span>
          ) : isPublic ? (
            <>
              <GlobeIcon className="h-2.5 w-2.5 shrink-0" />
              <span>Everyone</span>
            </>
          ) : (
            <>
              <LockIcon className="h-2.5 w-2.5 shrink-0" />
              <span>Only You</span>
            </>
          )}
        </button>

        <div
          className="relative inline-flex items-center"
          onMouseEnter={() => setShowTooltip(true)}
          onMouseLeave={() => setShowTooltip(false)}
        >
          <button
            ref={triggerRef}
            type="button"
            onClick={() => setShowTooltip((prev) => !prev)}
            onFocus={() => setShowTooltip(true)}
            onBlur={() => setShowTooltip(false)}
            aria-label="Account visibility details"
            title="Account visibility details"
            className="relative inline-flex h-4 w-4 items-center justify-center rounded-full border border-black/40 bg-neutral-100 text-neutral-700 hover:bg-neutral-200 hover:text-black transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer before:absolute before:-inset-3.5 before:content-['']"
          >
            <InfoIcon className="h-2.5 w-2.5" />
          </button>

          {showTooltip && (
            <>
              <div
                className="fixed inset-0 z-40 sm:hidden"
                onClick={() => setShowTooltip(false)}
                aria-hidden="true"
              />
              <div
                ref={tooltipRef}
                role="tooltip"
                style={style}
                className="absolute left-0 sm:left-7 top-7 sm:top-1/2 sm:-translate-y-1/2 z-50 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl border-2 border-black bg-white p-3 text-left text-black tooltip-animate"
              >
                <div className="space-y-1.5 text-xs">
                  <p className="font-bold leading-snug">
                    <span className="font-bold text-black">Everyone:</span>{" "}
                    <span className="text-neutral-700">Your profile is discoverable in player search and viewable by everyone.</span>
                  </p>
                  <p className="font-bold leading-snug">
                    <span className="font-bold text-black">Group Members:</span>{" "}
                    <span className="text-neutral-700">Your profile is only viewable by athletes who share a group with you.</span>
                  </p>
                  <p className="font-bold leading-snug">
                    <span className="font-bold text-black">Only You:</span>{" "}
                    <span className="text-neutral-700">Your profile is private; stats are hidden from public search.</span>
                  </p>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {toast && (
        <Toast
          role="status"
          onDismiss={() => {
            if (toastTimeoutRef.current !== null) clearTimeout(toastTimeoutRef.current);
            setToast(null);
          }}
        >
          <span>{toast}</span>
        </Toast>
      )}
      {error && (
        <p role="alert" className="mt-1.5 text-xs font-bold text-red-600">
          {error}
        </p>
      )}
    </div>
  );
}

export function PlayerNameEditor({ initialName }: { initialName: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || pending) return;
    if (trimmed === initialName.trim()) {
      setMessage("Name updated.");
      return;
    }
    setPending(true);
    setMessage(null);
    const result = await updatePlayerProfileAction({ name: trimmed });
    setMessage(result.ok ? "Name updated." : result.error);
    if (result.ok) router.refresh();
    setPending(false);
  };
  return (
    <form onSubmit={save} className="space-y-2">
      <label htmlFor="profile-name" className="block text-xs font-bold">
        Display name
      </label>
      <div className="flex gap-2">
        <input
          id="profile-name"
          required
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="min-w-0 flex-1 rounded-xl border-2 border-black px-3 py-2 font-bold text-base"
        />
        <Button type="submit" variant="primary" disabled={pending || !name.trim()}>
          {pending ? "Saving…" : "Save"}
        </Button>
      </div>
      {message && <p role="status" className="text-xs font-bold text-neutral-600">{message}</p>}
    </form>
  );
}

export function PlayerLogoutButton({ className }: { className?: string } = {}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const logout = async () => {
    setPending(true);
    clearRecentGroups();
    await playerLogoutAction();
    router.replace("/");
    router.refresh();
  };
  return (
    <button
      type="button"
      onClick={logout}
      disabled={pending}
      className={
        className ??
        "rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-[#fde047] disabled:opacity-60 cursor-pointer"
      }
    >
      {pending ? "Signing out…" : "Log Out"}
    </button>
  );
}

export function LeaveGroupButton({
  groupId,
  groupName,
  initialConfirming = false,
}: {
  groupId: string;
  groupName?: string;
  initialConfirming?: boolean;
}) {
  const router = useRouter();
  const [showModal, setShowModal] = useState(initialConfirming);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const leave = async () => {
    setPending(true);
    setError(null);
    const result = await leavePublicGroupAction({ groupId });
    if (result.ok) {
      removeRecentGroup(groupId);
      setShowModal(false);
      router.refresh();
    } else {
      setError(result.error ?? "Unable to leave group.");
      setPending(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null);
          setShowModal(true);
        }}
        disabled={pending}
        className="rounded-xl border-2 border-black bg-white px-2.5 py-1 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-[#ff6b6b] active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-60 cursor-pointer"
      >
        Leave
      </button>

      <ConfirmDialog
        isOpen={showModal}
        onClose={() => {
          if (!pending) {
            setError(null);
            setShowModal(false);
          }
        }}
        onConfirm={leave}
        title="Leave Group"
        description={
          <div className="space-y-3">
            <p>
              Are you sure you want to leave {groupName ? `"${groupName}"` : "this group"}?
            </p>
            {error && (
              <div
                role="alert"
                className="p-2.5 rounded-lg bg-red-100 border border-red-500 text-red-800 text-xs font-bold"
              >
                {error}
              </div>
            )}
          </div>
        }
        confirmText={pending ? "Leaving…" : "Leave"}
        cancelText="Cancel"
        confirmVariant="danger"
        disabled={pending}
        confirmDataTestId="confirm-leave-group-button"
      />
    </>
  );
}
