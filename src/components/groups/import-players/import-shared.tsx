"use client";

import Link from "next/link";
import { CustomDropdown } from "@/components/ui";
import { DUPR_PRESETS } from "@/lib/domain/rating-display";

export const RATING_OPTIONS = [
  ...DUPR_PRESETS,
  5.0,
  5.5,
].map((val) => ({
  value: String(val),
  label: `${val.toFixed(1)}`,
}));

const GENDER_OPTIONS = [
  { value: "", label: "Unspecified" },
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
];

/** The full-width lime button that ends each import step. */
export const IMPORT_PRIMARY_BUTTON_CLASS =
  "w-full py-3 px-4 rounded-xl border-2 border-black bg-accent text-black hover:bg-accent-hover text-sm sm:text-base font-black shadow-[3px_3px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 cursor-pointer transition-colors";

export interface ImportDefaults {
  readonly rating: string;
  readonly gender: string;
  readonly setRating: (value: string) => void;
  readonly setGender: (value: string) => void;
}

/** The default rating and gender for rows that give none. */
export function ImportDefaultsFields({ idPrefix, defaults }: { idPrefix: string; defaults: ImportDefaults }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <div className="space-y-1">
        <label
          htmlFor={`${idPrefix}-default-rating`}
          className="block text-[11px] font-black uppercase tracking-wide text-neutral-700"
        >
          Default Rating
        </label>
        <CustomDropdown
          id={`${idPrefix}-default-rating`}
          ariaLabel="Default Rating"
          value={defaults.rating}
          onChange={defaults.setRating}
          options={RATING_OPTIONS}
          sizeVariant="sm"
          className="w-full"
        />
      </div>
      <div className="space-y-1">
        <label
          htmlFor={`${idPrefix}-default-gender`}
          className="block text-[11px] font-black uppercase tracking-wide text-neutral-700"
        >
          Default Gender
        </label>
        <CustomDropdown
          id={`${idPrefix}-default-gender`}
          ariaLabel="Default Gender"
          value={defaults.gender}
          onChange={defaults.setGender}
          options={GENDER_OPTIONS}
          sizeVariant="sm"
          className="w-full"
        />
      </div>
    </div>
  );
}

/** The import's error, with a sign-in link when the session expired. */
export function ImportError({ error, groupId }: { error: string | null; groupId: string }) {
  if (!error) return null;
  if (error === "Not authorized") {
    const loginHref = `/player-login?next=${encodeURIComponent(`/g/${groupId}`)}`;
    return (
      <div
        role="alert"
        data-testid="import-auth-error"
        className="rounded-xl border-2 border-red-600 bg-red-50 px-3 py-2.5 text-xs font-bold text-red-700 flex flex-wrap items-center justify-between gap-2"
      >
        <span>Your session expired. Sign in again to import players.</span>
        <Link
          href={loginHref}
          className="underline underline-offset-2 font-black text-red-900 hover:text-black shrink-0"
        >
          Sign in →
        </Link>
      </div>
    );
  }
  return (
    <p role="alert" className="text-xs font-bold text-red-600">
      {error}
    </p>
  );
}
