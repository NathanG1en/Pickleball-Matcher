"use client";

import { CheckIcon } from "@/components/ui/icons";
import { OtpInput } from "@/components/ui/otp-input";
import { SettingsFieldError, settingsInputClass, settingsSaveButtonClass } from "./settings-fields";
import type { EmailSettings } from "./use-email-settings";

/** The account email: its verification status and code, and the form to change or add it. */
export function SettingsEmailSection({ email }: { email: EmailSettings }) {
  const { currentEmail, isEditingEmail, isEmailVerified } = email;
  return (
    <section className="space-y-4 rounded-2xl border-2 border-black bg-white p-4">
      <div>
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black uppercase tracking-wider text-black">Email</h3>
          {!isEditingEmail && (
            <button
              type="button"
              onClick={email.startEditing}
              data-testid="settings-change-email-button"
              className="-my-2 inline-flex min-h-11 items-center text-sm font-black text-black underline decoration-2 underline-offset-4 hover:decoration-accent"
            >
              {currentEmail ? "Change" : "Add"}
            </button>
          )}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className="text-sm font-black text-black [overflow-wrap:anywhere]">
            {currentEmail || <span className="font-bold text-neutral-600">No email yet</span>}
          </p>
          {currentEmail &&
            (isEmailVerified ? (
              <span
                data-testid="email-verified-badge"
                className="inline-flex items-center gap-1 rounded-md border-2 border-black bg-accent px-1.5 py-0.5 text-xs font-bold leading-none text-black"
              >
                <CheckIcon className="h-3 w-3" aria-hidden="true" />
                Verified
              </span>
            ) : (
              <span
                data-testid="email-unverified-badge"
                className="inline-flex items-center rounded-md border-2 border-black bg-warning px-1.5 py-0.5 text-xs font-bold leading-none text-black"
              >
                Not verified
              </span>
            ))}
        </div>
        {!currentEmail && !isEditingEmail && (
          <p className="mt-1.5 text-xs font-bold text-neutral-600">
            You don&apos;t have a way to recover your account if you forget your password.
          </p>
        )}
      </div>

      {currentEmail && !isEmailVerified && (
        <div data-testid="settings-email-verify" className="space-y-3 border-t-2 border-dashed border-neutral-200 pt-4">
          <p className="text-sm font-bold text-neutral-700">Enter the 6-digit code we sent.</p>
          <OtpInput
            key={email.codeRequest}
            id="settings-email-otp"
            ariaLabel="Email verification code"
            value={email.emailCode}
            onChange={email.changeCode}
            onComplete={email.handleVerifyCode}
            autoFocus={email.codeRequest > 0}
            disabled={email.codeChecking}
            status={email.codeChecking ? "checking" : "idle"}
            shakeSignal={email.codeShake}
          />
          {email.codeError && (
            <p role="alert" data-testid="settings-email-code-error" className="text-center text-xs font-bold text-red-600">
              {email.codeError}
            </p>
          )}
          <p aria-live="polite" className="text-center text-xs font-bold text-neutral-600">
            {email.resendState === "sent" ? (
              <span data-testid="settings-email-code-resent">New code sent.</span>
            ) : (
              <>
                Didn&apos;t get it?{" "}
                <button
                  type="button"
                  disabled={email.resendState === "sending"}
                  onClick={email.handleResendVerification}
                  data-testid="settings-resend-verification-button"
                  className="inline-flex min-h-11 items-center font-black text-black underline decoration-2 underline-offset-4 hover:decoration-accent disabled:opacity-60"
                >
                  {email.resendState === "sending" ? "Sending…" : "Resend code"}
                </button>
              </>
            )}
          </p>
        </div>
      )}

      {isEditingEmail && (
        <form onSubmit={email.handleUpdateEmail} noValidate data-testid="settings-email-form" className="space-y-3 border-t-2 border-dashed border-neutral-200 pt-4">
          <div className="space-y-1">
            <label
              htmlFor="settings-email-input"
              className="block text-xs font-bold text-neutral-700"
            >
              {currentEmail ? "New email" : "Email"}
            </label>
            <input
              id="settings-email-input"
              data-testid="settings-email-input"
              type="email"
              value={email.newEmail}
              onChange={(e) => email.changeNewEmail(e.target.value)}
              onBlur={email.touchEmail}
              autoComplete="email"
              autoFocus
              placeholder="you@example.com"
              className={settingsInputClass(email.showEmailError, "px-3 py-2")}
            />
            {email.showEmailError && (
              <SettingsFieldError testId="email-invalid-input-box">{email.emailValidation.message}</SettingsFieldError>
            )}
            {email.emailError && !email.showEmailError && (
              <SettingsFieldError testId="email-server-error">{email.emailError}</SettingsFieldError>
            )}
          </div>

          <div className="flex items-center justify-end gap-4">
            <button
              type="button"
              onClick={email.cancelEditing}
              className="inline-flex min-h-11 items-center text-sm font-bold text-neutral-700 underline decoration-2 underline-offset-4 hover:text-black"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={email.emailSaving || !email.hasEmailChanges}
              data-testid="save-email-button"
              className={settingsSaveButtonClass("px-3")}
            >
              {email.emailSaving ? "Sending…" : "Send code"}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
