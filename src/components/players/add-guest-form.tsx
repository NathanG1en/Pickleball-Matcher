"use client";

import React from "react";
import { RatingSlider } from "@/components/ui/rating-slider";

export interface AddGuestFormProps {
  readonly guestName: string;
  readonly onGuestNameChange: (value: string) => void;
  readonly guestGender: "male" | "female";
  readonly onGuestGenderChange: (value: "male" | "female") => void;
  readonly guestRating: number;
  readonly onGuestRatingChange: (value: number) => void;
  readonly onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  readonly isSubmitting?: boolean;
  /** Shows "Also saved to group roster." below the button. Omit when adding directly in the roster. */
  readonly showRosterNote?: boolean;
  /** Use "div" when nested inside an outer <form> (e.g. tournament creation forms). */
  readonly as?: "form" | "div";
  readonly id?: string;
  readonly role?: string;
  readonly ariaLabelledBy?: string;
  readonly nameInputId?: string;
  readonly ratingId?: string;
  readonly ratingTestId?: string;
  readonly submitLabel?: string;
  readonly className?: string;
}

/**
 * Canonical inline Add Guest form used across Open Play, Session Settings,
 * New Session Setup, Tournament Setup, and Group Roster.
 */
export function AddGuestForm({
  guestName,
  onGuestNameChange,
  guestGender,
  onGuestGenderChange,
  guestRating,
  onGuestRatingChange,
  onSubmit,
  isSubmitting = false,
  showRosterNote = true,
  as = "form",
  id,
  role,
  ariaLabelledBy,
  nameInputId = "guest-name-input",
  ratingId = "guest-rating-slider",
  ratingTestId = "guest-rating-slider",
  submitLabel = "+ Add Guest",
  className = "",
}: AddGuestFormProps) {
  const isDisabled = !guestName.trim() || isSubmitting;

  const content = (
    <>
      {/* Row 1: Guest Name input + M/F segmented toggle */}
      <div className="flex items-center gap-2">
        <input
          id={nameInputId}
          type="text"
          aria-label="Guest player name"
          placeholder="Guest player name"
          maxLength={60}
          value={guestName}
          onChange={(e) => onGuestNameChange(e.target.value)}
          onKeyDown={
            as === "div"
              ? (e) => {
                  if (e.key === "Enter" && !isDisabled) {
                    e.preventDefault();
                    onSubmit(e as unknown as React.FormEvent<HTMLFormElement>);
                  }
                }
              : undefined
          }
          className="flex-1 min-w-0 h-11 bg-white border-2 border-black rounded-xl px-3.5 text-base font-bold text-black placeholder:text-neutral-500 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
        />

        <div
          role="group"
          aria-label="Guest Gender"
          className="inline-flex h-11 shrink-0 rounded-xl border-2 border-black overflow-hidden bg-white"
        >
          <button
            type="button"
            aria-label="Male"
            aria-pressed={guestGender === "male"}
            onClick={() => onGuestGenderChange("male")}
            className={`w-11 h-full text-sm font-black transition-colors cursor-pointer touch-manipulation ${
              guestGender === "male"
                ? "bg-black text-white"
                : "bg-white text-black hover:bg-neutral-100"
            }`}
          >
            M
          </button>
          <button
            type="button"
            aria-label="Female"
            aria-pressed={guestGender === "female"}
            onClick={() => onGuestGenderChange("female")}
            className={`w-11 h-full border-l-2 border-black text-sm font-black transition-colors cursor-pointer touch-manipulation ${
              guestGender === "female"
                ? "bg-black text-white"
                : "bg-white text-black hover:bg-neutral-100"
            }`}
          >
            F
          </button>
        </div>
      </div>

      {/* Row 2: Compact Guest Rating slider + short 1-line description */}
      <RatingSlider
        id={ratingId}
        dataTestId={ratingTestId}
        label="Guest Rating"
        value={guestRating}
        onChange={onGuestRatingChange}
        showDescription={true}
        variant="compact"
      />

      {/* Row 3: Full-width primary lime CTA */}
      <div className="space-y-1.5">
        <button
          type={as === "form" ? "submit" : "button"}
          onClick={
            as === "div"
              ? (e) => onSubmit(e as unknown as React.FormEvent<HTMLFormElement>)
              : undefined
          }
          disabled={isDisabled}
          className="w-full min-h-12 py-3 px-4 rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] text-black text-base font-black shadow-[0_3px_0_0_#000] active:translate-y-0.5 active:shadow-[0_1px_0_0_#000] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-600 disabled:border-neutral-400 disabled:hover:bg-neutral-200 cursor-pointer touch-manipulation transition-[transform,background-color,box-shadow]"
        >
          {isSubmitting ? "Adding..." : submitLabel}
        </button>

        {showRosterNote && (
          <p className="text-center text-xs font-semibold text-neutral-500">
            Also saved to group roster.
          </p>
        )}
      </div>
    </>
  );

  if (as === "div") {
    return (
      <div
        id={id}
        role={role}
        aria-labelledby={ariaLabelledBy}
        className={`space-y-3.5 ${className}`}
      >
        {content}
      </div>
    );
  }

  return (
    <form
      id={id}
      role={role}
      aria-labelledby={ariaLabelledBy}
      onSubmit={onSubmit}
      className={`space-y-3.5 ${className}`}
    >
      {content}
    </form>
  );
}
