"use client";

import React from "react";
import { CloseButton } from "@/components/ui/close-button";
import { GearIcon } from "@/components/ui/icons";

export type SessionSettingsTab = "attendance" | "court_config" | "partners" | "stay_together" | "preferences";

export interface SessionSettingsModalProps {
  readonly tab: SessionSettingsTab;
  readonly canManage: boolean;
  readonly isPending: boolean;
  readonly dialogRef: React.RefObject<HTMLDivElement | null>;
  /** Present players and the court setup being edited, for the capacity banner and the footer. */
  readonly presentCount: number;
  readonly courtCount: number;
  readonly configCapacity: number;
  readonly configSitting: number;
  readonly isOverCapacity: boolean;
  /** Unsaved court changes turn the footer's Done button into a save. */
  readonly hasDirtyCourtConfig: boolean;
  readonly onTabChange: (tab: SessionSettingsTab) => void;
  readonly onClose: () => void;
  readonly onSaveCourtConfig: () => void;
  /** The selected tab's panel. */
  readonly children: React.ReactNode;
}

/** The session settings dialog: header, tab bar, the Courts capacity banner and the footer around one tab panel. */
export function SessionSettingsModal({
  tab,
  canManage,
  isPending,
  dialogRef,
  presentCount,
  courtCount,
  configCapacity,
  configSitting,
  isOverCapacity,
  hasDirtyCourtConfig,
  onTabChange,
  onClose,
  onSaveCourtConfig,
  children,
}: SessionSettingsModalProps) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="session-settings-modal-title"
      className="fixed inset-0 bg-black/55 backdrop-blur-[2px] z-50 flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isPending) {
          onClose();
        }
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !isPending) {
          e.stopPropagation();
          onClose();
        }
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="bg-surface border-[3px] border-black rounded-2xl max-w-lg w-full max-h-[88vh] flex flex-col overflow-hidden text-black focus:outline-none"
      >
        {/* Modal Header & Tabs (Static to box) */}
        <div className="pt-5 px-5 pb-0 shrink-0 bg-surface">
          <div className="flex items-center justify-between pb-3">
            <h3
              id="session-settings-modal-title"
              className="font-display text-xl sm:text-2xl font-black uppercase tracking-tight text-black flex items-center gap-2"
            >
              <GearIcon className="h-5 w-5 text-black shrink-0" />
              <span>Session Settings</span>
            </h3>
            <CloseButton
              onClick={onClose}
              ariaLabel="Close"
            />
          </div>

          {/* 4-Tab Full-Width Underline Navigation */}
          <div
            className={`grid ${canManage ? "grid-cols-4" : "grid-cols-2"} border-b border-divider -mx-5 px-2`}
            role="tablist"
            aria-label="Session settings modal tabs"
          >
            <button
              type="button"
              role="tab"
              id="tab-attendance"
              aria-controls="tabpanel-attendance"
              aria-selected={tab === "attendance"}
              onClick={() => onTabChange("attendance")}
              className={`py-2.5 px-1 text-center text-xs sm:text-sm border-b-[3px] -mb-[1px] transition-colors cursor-pointer whitespace-nowrap ${
                tab === "attendance"
                  ? "border-black text-black font-black"
                  : "border-transparent text-neutral-500 font-bold hover:text-black"
              }`}
            >
              Attendance
            </button>
            {canManage && (
              <button
                type="button"
                role="tab"
                id="tab-court-config"
                aria-controls="tabpanel-court-config"
                aria-selected={tab === "court_config"}
                onClick={() => onTabChange("court_config")}
                className={`py-2.5 px-1 text-center text-xs sm:text-sm border-b-[3px] -mb-[1px] transition-colors cursor-pointer whitespace-nowrap ${
                  tab === "court_config"
                    ? "border-black text-black font-black"
                    : "border-transparent text-neutral-500 font-bold hover:text-black"
                }`}
              >
                Courts
              </button>
            )}
            <button
              type="button"
              role="tab"
              id="tab-partners"
              aria-controls="tabpanel-partners"
              aria-selected={tab === "partners" || tab === "stay_together"}
              onClick={() => onTabChange("partners")}
              className={`py-2.5 px-1 text-center text-xs sm:text-sm border-b-[3px] -mb-[1px] transition-colors cursor-pointer whitespace-nowrap ${
                tab === "partners" || tab === "stay_together"
                  ? "border-black text-black font-black"
                  : "border-transparent text-neutral-500 font-bold hover:text-black"
              }`}
            >
              Partners
            </button>
            {canManage && (
              <button
                type="button"
                role="tab"
                id="tab-preferences"
                aria-controls="tabpanel-preferences"
                aria-selected={tab === "preferences"}
                onClick={() => onTabChange("preferences")}
                className={`py-2.5 px-1 text-center text-xs sm:text-sm border-b-[3px] -mb-[1px] transition-colors cursor-pointer whitespace-nowrap ${
                  tab === "preferences"
                    ? "border-black text-black font-black"
                    : "border-transparent text-neutral-500 font-bold hover:text-black"
                }`}
              >
                Prefs
              </button>
            )}
          </div>
        </div>

        {/* Pinned Live Capacity Status Bar for Courts Tab */}
        {tab === "court_config" && canManage && (
          <div
            data-testid="courts-live-capacity-banner"
            className={`px-5 py-2.5 text-xs font-bold border-b shrink-0 flex items-center gap-1.5 ${
              isOverCapacity
                ? "bg-rose-50 border-rose-200 text-rose-900"
                : "bg-accent/25 border-divider text-black"
            }`}
          >
            {isOverCapacity ? (
              <span>
                ⚠ {configCapacity} court spots vs. {presentCount} present — {configCapacity - presentCount} over
              </span>
            ) : configSitting > 0 ? (
              <span>
                ✓ {configCapacity} court spots · {configSitting} rotating
              </span>
            ) : (
              <span>
                ✓ {configCapacity} court spots · everyone plays
              </span>
            )}
          </div>
        )}

        {/* Scrollable Tab Content */}
        <div className="p-5 pt-4 flex-1 overflow-y-auto space-y-4">
              {children}
        </div>

        {/* Sticky Modal Footer */}
        <div className="px-5 py-3 border-t border-divider bg-surface shrink-0 flex items-center justify-between gap-3">
          <span className="text-xs font-bold text-neutral-600">
            {presentCount} present · {courtCount} {courtCount === 1 ? "court" : "courts"}
          </span>
          <button
            type="button"
            onClick={() => {
              if (canManage && (tab === "court_config" || hasDirtyCourtConfig)) {
                void onSaveCourtConfig();
              } else {
                onClose();
              }
            }}
            disabled={
              canManage &&
              (tab === "court_config" || hasDirtyCourtConfig) &&
              (isPending || isOverCapacity || courtCount < 1)
            }
            className="px-5 py-2 rounded-xl border-2 border-black bg-accent hover:bg-accent-hover text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-40 disabled:shadow-none cursor-pointer transition-[transform,background-color,box-shadow,border-color,color,opacity]"
          >
            {isPending && (tab === "court_config" || hasDirtyCourtConfig) ? "Saving..." : "Done"}
          </button>
        </div>
      </div>
    </div>
  );
}
