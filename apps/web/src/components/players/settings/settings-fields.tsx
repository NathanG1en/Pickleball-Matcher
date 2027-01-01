"use client";

import { AlertCircleSolidIcon, EyeIcon, EyeOffIcon } from "@/components/ui/icons";
import type { PasswordFieldState } from "./use-password-settings";

/** The bordered text input, red while it shows an error. */
export function settingsInputClass(hasError: boolean, padding: string): string {
  return `w-full rounded-xl border-2 ${
    hasError
      ? "border-red-500 bg-white text-red-600 outline-none ring-0 focus:border-red-500 focus:outline-none focus:ring-0"
      : "border-black bg-white text-black outline-none focus:outline-none focus:ring-2 focus:ring-black"
  } ${padding} text-base font-bold`;
}

/** The lime save button at the foot of each settings section. */
export function settingsSaveButtonClass(padding: string): string {
  return `rounded-xl border-2 border-black bg-accent ${padding} py-2 text-sm font-bold shadow-[2px_2px_0px_0px_#000] hover:bg-accent-hover active:translate-x-0.5 active:translate-y-0.5 cursor-pointer disabled:bg-neutral-200 disabled:text-neutral-500 disabled:cursor-not-allowed disabled:shadow-none disabled:hover:bg-neutral-200 disabled:hover:text-neutral-500 disabled:active:translate-x-0 disabled:active:translate-y-0`;
}

/** A field's error line, announced as an alert. */
export function SettingsFieldError({ testId, children }: { testId: string; children: React.ReactNode }) {
  return (
    <div
      role="alert"
      data-testid={testId}
      className="flex items-center gap-1.5 pt-1 text-xs font-bold text-red-600"
    >
      <AlertCircleSolidIcon className="h-4 w-4 shrink-0 text-red-600" />
      <span>{children}</span>
    </div>
  );
}

/** A password input with a show/hide toggle and its error line. */
export function PasswordField({
  id,
  label,
  placeholder,
  toggleLabel,
  toggleTestId,
  errorTestId,
  field,
}: {
  id: string;
  label: string;
  placeholder: string;
  /** Names the field in the toggle's label: "Show {toggleLabel}" / "Hide {toggleLabel}". */
  toggleLabel: string;
  toggleTestId: string;
  errorTestId: string;
  field: PasswordFieldState;
}) {
  return (
    <div className="space-y-1">
      <label
        htmlFor={id}
        className="block text-xs font-bold text-neutral-700"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          data-testid={id}
          type={field.visible ? "text" : "password"}
          value={field.value}
          onChange={(e) => field.change(e.target.value)}
          onBlur={field.touch}
          placeholder={placeholder}
          className={settingsInputClass(Boolean(field.error), "px-3 py-2 pr-10")}
        />
        <button
          type="button"
          onClick={field.toggleVisible}
          aria-label={field.visible ? `Hide ${toggleLabel}` : `Show ${toggleLabel}`}
          data-testid={toggleTestId}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-neutral-600 hover:text-black focus:outline-none focus:ring-2 focus:ring-black cursor-pointer"
        >
          {field.visible ? (
            <EyeOffIcon className="h-4 w-4" />
          ) : (
            <EyeIcon className="h-4 w-4" />
          )}
        </button>
      </div>
      {field.error && <SettingsFieldError testId={errorTestId}>{field.error}</SettingsFieldError>}
    </div>
  );
}
