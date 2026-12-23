"use client";

import { ChevronDownIcon } from "@/components/ui/icons";
import { PROFILE_VISIBILITY_RANKS } from "@/lib/privacy/profile-visibility";
import { PORTION_CONFIGS, VISIBILITY_LEVEL_OPTIONS } from "./settings-config";
import { settingsSaveButtonClass } from "./settings-fields";
import type { PrivacySettings } from "./use-privacy-settings";

const ceilingLabel = (level: string) => (level === "only_you" ? "Only You" : "Group Members");

/** One drawer per part of the profile, each with who may see it. */
export function SettingsPrivacyPanel({ privacy }: { privacy: PrivacySettings }) {
  return (
    <>
      <div>
        <h3 className="text-sm font-black uppercase tracking-wider text-black">
          Privacy Controls
        </h3>
        <p className="mt-0.5 text-xs font-bold text-neutral-600">
          Customize who can discover your profile and see each section of your athlete activity.
        </p>
      </div>

      <div id="privacy-controls-content" className="space-y-2.5">
        {PORTION_CONFIGS.map((portion) => (
          <PrivacyPortionDrawer key={portion.key} portion={portion} privacy={privacy} />
        ))}
      </div>

      {privacy.privacyError && (
        <div
          role="alert"
          className="rounded-lg border border-red-500 bg-red-100 p-2 text-xs font-bold text-red-800"
        >
          {privacy.privacyError}
        </div>
      )}

      <div className="flex justify-end pt-2">
        <button
          type="button"
          onClick={privacy.handleSavePrivacy}
          disabled={privacy.privacySaving || !privacy.hasPrivacyChanges}
          data-testid="save-privacy-settings-button"
          className={settingsSaveButtonClass("px-4")}
        >
          {privacy.privacySaving ? "Saving…" : "Save Privacy Settings"}
        </button>
      </div>
    </>
  );
}

function PrivacyPortionDrawer({
  portion,
  privacy,
}: {
  portion: (typeof PORTION_CONFIGS)[number];
  privacy: PrivacySettings;
}) {
  const { visibilityInput } = privacy;
  const isOpenDrawer = Boolean(privacy.openDrawers[portion.key]);
  const currentSelected =
    VISIBILITY_LEVEL_OPTIONS.find(
      (opt) => opt.value === visibilityInput[portion.key],
    ) ?? VISIBILITY_LEVEL_OPTIONS[0];
  const CurrentIcon = currentSelected.icon;
  const currentCeiling = visibilityInput.profile;
  const isCapped = portion.key !== "profile" && currentCeiling !== "everyone";

  return (
    <div
      data-testid={`portion-visibility-${portion.key}`}
      className="rounded-2xl border-2 border-black bg-white overflow-hidden transition-[transform,background-color,box-shadow,border-color,color,opacity]"
    >
      {/* Drawer Toggle Header */}
      <button
        type="button"
        onClick={() => privacy.toggleDrawer(portion.key)}
        aria-expanded={isOpenDrawer}
        aria-controls={`drawer-content-${portion.key}`}
        data-testid={`toggle-drawer-${portion.key}`}
        className="flex w-full items-center justify-between gap-3 p-3 text-left transition hover:bg-neutral-50 cursor-pointer"
      >
        <div className="min-w-0 flex-1">
          <span className="block text-xs font-bold text-black">
            {portion.label}
          </span>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1 rounded-full border border-black/30 bg-neutral-100 px-2.5 py-0.5 text-xs font-bold text-neutral-700">
            <CurrentIcon className="h-3 w-3 shrink-0" />
            <span>{currentSelected.label}</span>
          </span>
          <ChevronDownIcon
            className={`h-4 w-4 text-neutral-600 transition-transform duration-200 ${
              isOpenDrawer ? "rotate-180" : ""
            }`}
          />
        </div>
      </button>

      {/* Drawer Content */}
      {isOpenDrawer && (
        <div
          id={`drawer-content-${portion.key}`}
          className="border-t-2 border-neutral-100 bg-neutral-50/60 p-3 space-y-2"
        >
          {isCapped && (
            <p className="text-xs font-bold text-neutral-600 mb-1">
              Visibility ceiling:{" "}
              {ceilingLabel(currentCeiling)} (from Profile Page)
            </p>
          )}
          <div
            className="space-y-1.5"
            role="radiogroup"
            aria-label={`${portion.label} visibility`}
          >
            {VISIBILITY_LEVEL_OPTIONS.map((opt) => {
              const isSelected = visibilityInput[portion.key] === opt.value;
              const Icon = opt.icon;
              const isExceedingCeiling =
                portion.key !== "profile" &&
                PROFILE_VISIBILITY_RANKS[opt.value] >
                  PROFILE_VISIBILITY_RANKS[currentCeiling];
              const optionDesc = portion.optionDescriptions[opt.value];

              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  aria-label={`${portion.label}: ${opt.label}. ${optionDesc}`}
                  aria-disabled={isExceedingCeiling}
                  disabled={isExceedingCeiling}
                  title={
                    isExceedingCeiling
                      ? `Limited by Profile Page (${ceilingLabel(currentCeiling)})`
                      : undefined
                  }
                  data-testid={`${portion.key}-visibility-${opt.value}`}
                  onClick={() => {
                    if (isExceedingCeiling) return;
                    privacy.selectLevel(portion.key, opt.value);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-xl border-2 p-2.5 text-left transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                    isExceedingCeiling
                      ? "border-neutral-200 bg-neutral-100/60 opacity-40 cursor-not-allowed"
                      : isSelected
                      ? "border-black bg-white shadow-[1.5px_1.5px_0px_0px_#000] cursor-pointer"
                      : "border-neutral-200 bg-white hover:border-black/50 hover:bg-neutral-50 cursor-pointer"
                  }`}
                >
                  {/* Left: Option Label & Description */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-black" />
                      <span className="text-xs font-bold text-black">
                        {opt.label}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-normal text-neutral-600 leading-snug">
                      {optionDesc}
                    </p>
                  </div>

                  {/* Right: Radio Button (turns green when selected) */}
                  <div
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-[transform,background-color,box-shadow,border-color,color,opacity] ${
                      isSelected
                        ? "border-black bg-accent"
                        : "border-neutral-400 bg-white"
                    }`}
                    aria-hidden="true"
                  >
                    {isSelected && (
                      <div className="h-2 w-2 rounded-full bg-black" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
