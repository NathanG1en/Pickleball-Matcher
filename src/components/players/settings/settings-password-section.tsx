"use client";

import { PasswordField, SettingsFieldError, settingsSaveButtonClass } from "./settings-fields";
import type { PasswordSettings } from "./use-password-settings";

/** Sets a first password, or changes the current one. */
export function SettingsPasswordSection({ password }: { password: PasswordSettings }) {
  const { accountHasPassword } = password;
  return (
    <section className="space-y-3 rounded-2xl border-2 border-black bg-white p-4">
      <div>
        <h3 className="text-sm font-black uppercase tracking-wider text-black">
          {accountHasPassword ? "Change Password" : "Set Password"}
        </h3>
      </div>

      <form onSubmit={password.handleUpdatePassword} noValidate className="space-y-3">
        {/* Current Password: asked for only when the account already has one */}
        {accountHasPassword && (
          <PasswordField
            id="settings-current-password"
            label="Current Password"
            placeholder="Enter current password"
            toggleLabel="current password"
            toggleTestId="toggle-current-password-visibility"
            errorTestId="current-password-error"
            field={password.current}
          />
        )}

        <PasswordField
          id="settings-new-password"
          label="New Password"
          placeholder="At least 10 characters"
          toggleLabel="new password"
          toggleTestId="toggle-new-password-visibility"
          errorTestId="new-password-error"
          field={password.next}
        />

        <PasswordField
          id="settings-confirm-password"
          label="Confirm New Password"
          placeholder="Re-enter new password"
          toggleLabel="confirm new password"
          toggleTestId="toggle-confirm-password-visibility"
          errorTestId="confirm-password-error"
          field={password.confirm}
        />

        {password.passwordGeneralError && (
          <SettingsFieldError testId="password-general-error">{password.passwordGeneralError}</SettingsFieldError>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={password.passwordSaving || !password.hasPasswordChanges}
            data-testid="save-password-button"
            className={settingsSaveButtonClass("px-3")}
          >
            {password.passwordSaving ? "Saving…" : accountHasPassword ? "Update Password" : "Set Password"}
          </button>
        </div>
      </form>
    </section>
  );
}
