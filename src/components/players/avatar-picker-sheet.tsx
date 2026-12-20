"use client";

import { useState } from "react";
import { BottomSheet } from "@/components/ui/bottom-sheet";
import { CheckIcon } from "@/components/ui/icons";
import { AvatarContent } from "@/components/players/avatar-content";
import {
  AVATAR_COLORS,
  AVATAR_ICONS,
  getAvatarBgClass,
  getDefaultAvatarColorId,
} from "@/lib/domain/avatar";
import { updatePlayerAvatarAction } from "@/app/actions/player-account";

export interface AvatarPickerSheetProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly name: string;
  readonly currentAvatarColor?: string | null;
  readonly currentAvatarIcon?: string | null;
  readonly onSaved: (avatarColor: string | null, avatarIcon: string | null) => void;
}

export function AvatarPickerSheet({
  isOpen,
  onClose,
  name,
  currentAvatarColor,
  currentAvatarIcon,
  onSaved,
}: AvatarPickerSheetProps) {
  const effectiveInitialColor = currentAvatarColor ?? getDefaultAvatarColorId(name);
  const effectiveInitialIcon = currentAvatarIcon ?? "initials";

  const [selectedColor, setSelectedColor] = useState<string>(effectiveInitialColor);
  const [selectedIcon, setSelectedIcon] = useState<string>(effectiveInitialIcon);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const hasChanges =
    selectedColor !== effectiveInitialColor || selectedIcon !== effectiveInitialIcon;

  const previewBgClass = getAvatarBgClass(name, selectedColor);

  const handleSave = async () => {
    if (saving || !hasChanges) return;
    setSaving(true);
    setError(null);
    try {
      const result = await updatePlayerAvatarAction({
        avatarColor: selectedColor,
        avatarIcon: selectedIcon,
      });
      if (!result.ok) {
        setError(result.error ?? "Unable to update your avatar.");
        setSaving(false);
        return;
      }
      onSaved(result.data.avatarColor, result.data.avatarIcon);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to update your avatar.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <BottomSheet
      isOpen={isOpen}
      onClose={onClose}
      ariaLabel="Customize avatar"
      dataTestId="avatar-picker-sheet"
      closeButtonTestId="close-avatar-picker-button"
    >
      <div className="space-y-5">
        <div className="flex flex-col items-center gap-2 pt-1">
          <h2 className="px-14 text-center font-display text-xl font-black uppercase text-black">
            Customize Avatar
          </h2>
          <div
            aria-hidden="true"
            data-testid="avatar-picker-preview"
            className={`w-20 h-20 rounded-full border-[2.5px] border-black ${previewBgClass} flex items-center justify-center font-display text-2xl font-black text-black select-none`}
          >
            <AvatarContent
              name={name}
              avatarIcon={selectedIcon}
              iconClassName="w-9 h-9 text-black"
              fallbackText="P"
            />
          </div>
        </div>

        {/* Icon or Name selection */}
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-neutral-700">
            Icon or Initials
          </p>
          <div className="grid grid-cols-4 gap-2">
            {AVATAR_ICONS.map((iconOption) => {
              const isSelected = selectedIcon === iconOption.id;
              return (
                <button
                  key={iconOption.id}
                  type="button"
                  onClick={() => setSelectedIcon(iconOption.id)}
                  aria-pressed={isSelected}
                  data-testid={`avatar-icon-option-${iconOption.id}`}
                  className={`flex flex-col items-center justify-center gap-1 rounded-xl border-2 px-2 py-2.5 text-xs font-bold transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${
                    isSelected
                      ? "border-black bg-[#ccff00] text-black shadow-[2px_2px_0px_0px_#000]"
                      : "border-black/25 bg-white text-black hover:border-black"
                  }`}
                >
                  <span className="flex h-6 w-6 items-center justify-center font-display text-sm font-black">
                    <AvatarContent
                      name={name}
                      avatarIcon={iconOption.id}
                      iconClassName="w-5 h-5 text-black"
                      fallbackText="P"
                    />
                  </span>
                  <span className="truncate max-w-full">{iconOption.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Pastel background color selection */}
        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wide text-neutral-700">
            Background Color
          </p>
          <div className="flex flex-wrap items-center gap-2.5">
            {AVATAR_COLORS.map((color) => {
              const isSelected = selectedColor === color.id;
              return (
                <button
                  key={color.id}
                  type="button"
                  onClick={() => setSelectedColor(color.id)}
                  aria-label={color.label}
                  aria-pressed={isSelected}
                  title={color.label}
                  data-testid={`avatar-color-option-${color.id}`}
                  className={`w-10 h-10 rounded-full border-2 border-black ${color.bgClass} flex items-center justify-center transition-transform cursor-pointer ${
                    isSelected
                      ? "ring-2 ring-black ring-offset-2 scale-105"
                      : "hover:scale-105"
                  }`}
                >
                  {isSelected && <CheckIcon className="w-4 h-4 text-black stroke-[3]" />}
                </button>
              );
            })}
          </div>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-lg border border-red-500 bg-red-100 p-2.5 text-xs font-bold text-red-800"
          >
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2 pt-2 border-t-2 border-neutral-200">
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border-2 border-black bg-white px-4 py-2 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 cursor-pointer disabled:opacity-60"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || !hasChanges}
            data-testid="save-avatar-button"
            className="rounded-xl border-2 border-black bg-[#ccff00] px-4 py-2 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-[#b8eb00] active:translate-x-0.5 active:translate-y-0.5 cursor-pointer disabled:bg-neutral-200 disabled:text-neutral-500 disabled:cursor-not-allowed disabled:shadow-none"
          >
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </BottomSheet>
  );
}

