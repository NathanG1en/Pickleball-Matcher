"use client";

import { useMemo, useState } from "react";
import { updatePlayerPrivacyAction } from "@/app/actions/players";
import type { ProfileVisibilityLevel, ProfileVisibilitySettings } from "@/lib/domain/types";
import { clampVisibilityLevel, parseProfileVisibilitySettings } from "@/lib/privacy/profile-visibility";
import { PORTION_CONFIGS } from "./settings-config";

export interface PrivacySettingsOptions {
  readonly initialVisibilitySettings?: ProfileVisibilitySettings;
  readonly initialIsPublic: boolean;
  readonly initialOpenDrawers: Record<string, boolean>;
  readonly refresh: () => void;
  readonly showToast: (message: string) => void;
  readonly onProfilePrivacyUpdated?: (newSettings: ProfileVisibilitySettings, isPublic: boolean) => void;
}

/** The settings modal's privacy tab: who sees each part of the profile (#291). */
export function usePrivacySettings({
  initialVisibilitySettings,
  initialIsPublic,
  initialOpenDrawers,
  refresh,
  showToast,
  onProfilePrivacyUpdated,
}: PrivacySettingsOptions) {
  const baseVisibility = useMemo(
    () => parseProfileVisibilitySettings(initialVisibilitySettings, initialIsPublic),
    [initialVisibilitySettings, initialIsPublic],
  );
  const [visibilityInput, setVisibilityInput] = useState<ProfileVisibilitySettings>(() =>
    parseProfileVisibilitySettings(initialVisibilitySettings, initialIsPublic),
  );
  const [openDrawers, setOpenDrawers] = useState<Record<string, boolean>>(initialOpenDrawers);
  const [privacySaving, setPrivacySaving] = useState(false);
  const [privacyError, setPrivacyError] = useState<string | null>(null);

  const hasPrivacyChanges = PORTION_CONFIGS.some(
    (portion) => visibilityInput[portion.key] !== baseVisibility[portion.key],
  );

  const handleSavePrivacy = async () => {
    if (privacySaving || !hasPrivacyChanges) return;
    setPrivacySaving(true);
    setPrivacyError(null);

    try {
      const targetIsPublic = visibilityInput.profile !== "only_you";
      const res = await updatePlayerPrivacyAction({
        isPublic: targetIsPublic,
        visibilitySettings: visibilityInput,
      });

      if (!res.ok) {
        setPrivacyError(res.error ?? "Failed to update privacy settings.");
        setPrivacySaving(false);
        return;
      }

      onProfilePrivacyUpdated?.(visibilityInput, targetIsPublic);
      showToast("Privacy settings updated");
      refresh();
    } catch (err) {
      setPrivacyError(err instanceof Error ? err.message : "Failed to update privacy settings.");
    } finally {
      setPrivacySaving(false);
    }
  };

  return {
    visibilityInput,
    openDrawers,
    privacySaving,
    privacyError,
    hasPrivacyChanges,
    toggleDrawer: (key: string) => {
      setOpenDrawers((prev) => ({
        ...prev,
        [key]: !prev[key],
      }));
    },
    /** Sets one part's level. Lowering the profile page lowers every part above it to match. */
    selectLevel: (key: keyof ProfileVisibilitySettings, level: ProfileVisibilityLevel) => {
      if (key === "profile") {
        setVisibilityInput({
          profile: level,
          activities: clampVisibilityLevel(visibilityInput.activities, level),
          ratingStats: clampVisibilityLevel(visibilityInput.ratingStats, level),
          chemistry: clampVisibilityLevel(visibilityInput.chemistry, level),
          groups: clampVisibilityLevel(visibilityInput.groups, level),
        });
      } else {
        setVisibilityInput({
          ...visibilityInput,
          [key]: level,
        });
      }
    },
    handleSavePrivacy,
  };
}

export type PrivacySettings = ReturnType<typeof usePrivacySettings>;
