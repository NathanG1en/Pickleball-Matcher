"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CloseButton } from "@/components/ui/close-button";
import { Toast } from "@/components/ui/toast";
import { useDialogFocusTrap } from "@/components/ui/use-dialog-focus-trap";
import { useTimedToast } from "@/components/ui/use-timed-toast";
import { PushAlertsControl } from "@/components/polls/push-alerts-control";
import { GearIcon } from "@/components/ui/icons";
import type { ProfileVisibilitySettings } from "@/lib/domain/types";
import type { ConnectedAppsSettings } from "@/lib/mcp/connection-service";
import { SettingsConnectedAppsSection } from "./settings/settings-connected-apps-section";
import { SettingsEmailSection } from "./settings/settings-email-section";
import { SettingsPasswordSection } from "./settings/settings-password-section";
import { SettingsPrivacyPanel } from "./settings/settings-privacy-panel";
import { useEmailSettings } from "./settings/use-email-settings";
import { usePasswordSettings } from "./settings/use-password-settings";
import { usePrivacySettings } from "./settings/use-privacy-settings";

export { PORTION_CONFIGS, VISIBILITY_LEVEL_OPTIONS, validateEmailFormat } from "./settings/settings-config";

type SettingsTab = "account" | "privacy" | "notifications";

const SETTINGS_TABS: readonly { id: SettingsTab; label: string }[] = [
  { id: "account", label: "Account" },
  { id: "privacy", label: "Privacy" },
  { id: "notifications", label: "Alerts" },
];

export interface UserSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialTab?: SettingsTab;
  initialEmail?: string | null;
  initialEmailVerified?: boolean;
  hasPassword?: boolean;
  /** Null while connecting apps is turned off (#318). */
  connectedApps?: ConnectedAppsSettings | null;
  initialVisibilitySettings?: ProfileVisibilitySettings;
  initialIsPublic?: boolean;
  initialOpenDrawers?: Record<string, boolean>;
  onProfilePrivacyUpdated?: (newSettings: ProfileVisibilitySettings, isPublic: boolean) => void;
  onEmailUpdated?: (newEmail: string) => void;
  onEmailVerified?: (email: string) => void;
}

export function UserSettingsModal({
  isOpen,
  onClose,
  initialTab = "account",
  initialEmail = "",
  initialEmailVerified = false,
  hasPassword = true,
  connectedApps = null,
  initialVisibilitySettings,
  initialIsPublic = true,
  initialOpenDrawers = {},
  onProfilePrivacyUpdated,
  onEmailUpdated,
  onEmailVerified,
}: UserSettingsModalProps) {
  const router = useRouter();
  const generatedId = useId();
  const titleId = `${generatedId}-title`;
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);

  // Handle escape key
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

  // Each tab's state lives here, not in its section, so it outlasts closing and reopening.
  const toast = useTimedToast();
  const refresh = () => router.refresh();
  const email = useEmailSettings({
    initialEmail: initialEmail ?? "",
    initialEmailVerified: initialEmailVerified ?? false,
    refresh,
    showToast: toast.show,
    onEmailUpdated,
    onEmailVerified,
  });
  const password = usePasswordSettings({ hasPassword, refresh, showToast: toast.show });
  const privacy = usePrivacySettings({
    initialVisibilitySettings,
    initialIsPublic,
    initialOpenDrawers,
    refresh,
    showToast: toast.show,
    onProfilePrivacyUpdated,
  });

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, isOpen);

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
        className="relative flex flex-col w-full max-w-lg max-h-[88vh] rounded-2xl border-[3px] border-black bg-surface text-black overflow-hidden focus:outline-none"
      >
        {/* Fixed Header & Underline Tabs */}
        <div className="pt-5 px-5 pb-0 shrink-0 bg-surface">
          <div className="flex items-center justify-between gap-3 pb-3">
            <h2
              id={titleId}
              className="min-w-0 font-display text-xl sm:text-2xl font-black uppercase tracking-tight text-black flex items-center gap-2"
            >
              <GearIcon className="h-5 w-5 text-black shrink-0" />
              <span>Settings</span>
            </h2>
            {/* shrink-0 so nothing in the header can push the close button out of the dialog */}
            <CloseButton
              onClick={onClose}
              ariaLabel="Close settings"
              data-testid="settings-close-button"
            />
          </div>

          <div
            role="tablist"
            aria-label="Settings categories"
            className="grid grid-cols-3 border-b border-divider -mx-5 px-2"
          >
            {SETTINGS_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={activeTab === tab.id}
                aria-controls={`tabpanel-${tab.id}`}
                data-testid={`tab-${tab.id}`}
                onClick={() => setActiveTab(tab.id)}
                className={`py-2.5 px-1 text-center text-xs sm:text-sm border-b-[3px] -mb-[1px] transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === tab.id
                    ? "border-black text-black font-black"
                    : "border-transparent text-neutral-500 font-bold hover:text-black"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto p-6 sm:p-7 space-y-6">
          <div
            id="tabpanel-account"
            role="tabpanel"
            aria-labelledby="tab-account"
            className={activeTab === "account" ? "space-y-6" : "hidden"}
          >
            <SettingsEmailSection email={email} />
            <SettingsPasswordSection password={password} />
            {connectedApps && <SettingsConnectedAppsSection settings={connectedApps} />}
          </div>

          <div
            id="tabpanel-privacy"
            role="tabpanel"
            aria-labelledby="tab-privacy"
            className={activeTab === "privacy" ? "space-y-4" : "hidden"}
          >
            <SettingsPrivacyPanel privacy={privacy} />
          </div>

          <div
            id="tabpanel-notifications"
            role="tabpanel"
            aria-labelledby="tab-notifications"
            className={activeTab === "notifications" ? "space-y-4" : "hidden"}
          >
            <PushAlertsControl variant="settings" />
          </div>
        </div>

        {/* Success Toast */}
        {toast.message && (
          <Toast role="status" onDismiss={toast.dismiss}>
            <span>{toast.message}</span>
          </Toast>
        )}
      </div>
    </div>
  );
}
