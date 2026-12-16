"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, CustomDropdown, Input, Label, Modal } from "@/components/ui";
import { updatePlayerAction } from "@/app/actions/players";
import {
  DUPR_MAX,
  DUPR_MIN,
  formatDupr,
  formatDuprValue,
  normalizeInitialRating,
} from "@/lib/domain/rating-display";
import { createIdempotencyKey } from "@/lib/utils/idempotency";
import type { PlayerRecord } from "@/lib/domain/types";

const DUPR_INPUT_REGEX = /^\d+(?:\.\d{1,3})?$/;

function parseDuprInput(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed || !DUPR_INPUT_REGEX.test(trimmed)) return null;
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed) || parsed < DUPR_MIN || parsed > DUPR_MAX) {
    return null;
  }
  return parsed;
}

type RatingStep = "idle" | "editing" | "confirming";

export interface EditGuestModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly guestPlayer: PlayerRecord | null;
  readonly groupId: string;
  readonly initialFocus?: "name" | "gender";
  readonly initialRatingStep?: RatingStep;
  readonly onGuestUpdated?: (updatedName: string, updatedGender?: "male" | "female") => void;
}

export function EditGuestModal({
  isOpen,
  onClose,
  guestPlayer,
  groupId,
  initialFocus = "name",
  initialRatingStep = "idle",
  onGuestUpdated,
}: EditGuestModalProps) {
  if (!isOpen || !guestPlayer) return null;

  return (
    <EditGuestModalContent
      onClose={onClose}
      guestPlayer={guestPlayer}
      groupId={groupId}
      initialFocus={initialFocus}
      initialRatingStep={initialRatingStep}
      onGuestUpdated={onGuestUpdated}
    />
  );
}

function EditGuestModalContent({
  onClose,
  guestPlayer,
  groupId,
  initialFocus = "name",
  initialRatingStep = "idle",
  onGuestUpdated,
}: {
  readonly onClose: () => void;
  readonly guestPlayer: PlayerRecord;
  readonly groupId: string;
  readonly initialFocus?: "name" | "gender";
  readonly initialRatingStep?: RatingStep;
  readonly onGuestUpdated?: (updatedName: string, updatedGender?: "male" | "female") => void;
}) {
  const router = useRouter();
  const [name, setName] = useState(guestPlayer.name);
  const [gender, setGender] = useState<"male" | "female">(
    guestPlayer.gender === "female" ? "female" : "male",
  );
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // One-time starting rating state
  const [ratingAlreadyEdited, setRatingAlreadyEdited] = useState(
    Boolean(guestPlayer.initialRatingEdited),
  );
  const [displayedInitialRatingElo, setDisplayedInitialRatingElo] = useState(
    guestPlayer.initialRating,
  );
  const [ratingStep, setRatingStep] = useState<RatingStep>(
    guestPlayer.initialRatingEdited ? "idle" : initialRatingStep,
  );
  const [ratingInput, setRatingInput] = useState("");
  const [confirmRatingInput, setConfirmRatingInput] = useState("");
  const [ratingError, setRatingError] = useState<string | null>(null);
  const [isSavingRating, setIsSavingRating] = useState(false);

  const currentStartingRatingLabel = formatDupr(displayedInitialRatingElo);

  const parsedRating = parseDuprInput(ratingInput);
  const parsedConfirmRating = parseDuprInput(confirmRatingInput);
  const hasTypedRating = ratingInput.trim().length > 0;
  const hasTypedConfirm = confirmRatingInput.trim().length > 0;
  const isRatingValid = parsedRating !== null;
  const isRatingConfirmed =
    isRatingValid &&
    parsedConfirmRating !== null &&
    normalizeInitialRating(parsedRating) === normalizeInitialRating(parsedConfirmRating);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ratingStep !== "idle") return;

    const trimmed = name.trim();
    if (!trimmed) {
      setError("Guest name cannot be empty.");
      return;
    }

    if (trimmed === guestPlayer.name && gender === guestPlayer.gender) {
      onClose();
      return;
    }

    setIsSaving(true);
    setError(null);

    try {
      const res = await updatePlayerAction({
        groupId,
        playerId: guestPlayer.id,
        name: trimmed,
        gender,
        idempotencyKey: createIdempotencyKey("guest_edit"),
      });

      if (res.ok) {
        onGuestUpdated?.(trimmed, gender);
        onClose();
      } else {
        setError(res.error ?? "Failed to update guest.");
      }
    } catch {
      setError("An unexpected error occurred while updating guest.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleRequestRatingConfirmation = () => {
    if (parsedRating === null) {
      setRatingError(`Enter a rating between ${DUPR_MIN.toFixed(1)} and ${DUPR_MAX.toFixed(1)}.`);
      return;
    }
    if (!isRatingConfirmed) {
      setRatingError("Ratings do not match. Re-enter the same rating.");
      return;
    }
    setRatingError(null);
    setRatingStep("confirming");
  };

  const handleConfirmRatingChange = async () => {
    if (parsedRating === null || parsedConfirmRating === null || !isRatingConfirmed) {
      return;
    }

    setIsSavingRating(true);
    setRatingError(null);

    try {
      const res = await updatePlayerAction({
        groupId,
        playerId: guestPlayer.id,
        initialRating: parsedRating,
        confirmInitialRating: parsedConfirmRating,
        idempotencyKey: createIdempotencyKey("guest_rating_edit"),
      });

      if (res.ok) {
        setDisplayedInitialRatingElo(normalizeInitialRating(parsedRating));
        setRatingAlreadyEdited(true);
        setRatingStep("idle");
        setRatingInput("");
        setConfirmRatingInput("");
        router.refresh();
      } else {
        setRatingError(res.error ?? "Failed to update starting rating.");
        setRatingStep("editing");
      }
    } catch {
      setRatingError("An unexpected error occurred while updating starting rating.");
      setRatingStep("editing");
    } finally {
      setIsSavingRating(false);
    }
  };

  const handleClose = () => {
    setError(null);
    setRatingError(null);
    onClose();
  };

  const isRatingFlowActive = !ratingAlreadyEdited && ratingStep !== "idle";

  return (
    <Modal
      isOpen={true}
      onClose={handleClose}
      size="sm"
      role="dialog"
      title="Edit Guest"
      description={`Update details for guest "${guestPlayer.name}".`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div
            role="alert"
            className="p-3 bg-red-100 border-2 border-red-500 rounded-xl text-red-700 text-xs font-bold"
          >
            {error}
          </div>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="edit-guest-name-input">Guest Name</Label>
          <Input
            id="edit-guest-name-input"
            type="text"
            required
            autoFocus={initialFocus === "name"}
            maxLength={60}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              if (error) setError(null);
            }}
            placeholder="e.g. Jordan Smith"
          />
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="edit-guest-gender-select">Guest Gender</Label>
          <CustomDropdown
            id="edit-guest-gender-select"
            ariaLabel="Guest Gender"
            value={gender}
            onChange={(val) => {
              setGender(val as "male" | "female");
              if (error) setError(null);
            }}
            options={[
              { value: "male", label: "Male" },
              { value: "female", label: "Female" },
            ]}
            sizeVariant="sm"
            className="w-full"
            buttonClassName="w-full justify-between"
          />
        </div>

        {/* Starting Rating Section */}
        <div className="space-y-1.5">
          <Label>Starting Rating</Label>

          {ratingAlreadyEdited ? (
            <div
              data-testid="starting-rating-locked"
              className="rounded-xl border-2 border-black bg-[#fffdf5] px-3.5 py-2.5 flex items-center justify-between gap-2"
            >
              <span className="text-base font-black text-black">
                {currentStartingRatingLabel}
              </span>
              <span className="text-xs font-bold text-neutral-500">
                One-time edit used
              </span>
            </div>
          ) : ratingStep === "idle" ? (
            <div
              data-testid="starting-rating-idle"
              className="rounded-xl border-2 border-black bg-[#fffdf5] p-3 flex items-center justify-between gap-3"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-base font-black text-black leading-none">
                    {currentStartingRatingLabel}
                  </span>
                  <span className="inline-flex items-center rounded-md border border-black bg-[#ccff00] px-1.5 py-0.5 text-[11px] font-black text-black leading-none">
                    1 edit available
                  </span>
                </div>
                <p className="text-xs font-bold text-neutral-600">
                  This rating can only be changed once.
                </p>
              </div>
              <button
                type="button"
                data-testid="edit-guest-rating-toggle"
                onClick={() => {
                  setRatingStep("editing");
                  setRatingInput("");
                  setConfirmRatingInput("");
                  setRatingError(null);
                }}
                className="shrink-0 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 px-3 py-1.5 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-all cursor-pointer"
              >
                Edit
              </button>
            </div>
          ) : ratingStep === "editing" ? (
            <div
              data-testid="edit-guest-rating-panel"
              className="rounded-xl border-2 border-black bg-[#fffdf5] p-3.5 space-y-3"
            >
              <p className="text-xs font-bold text-neutral-700 leading-snug">
                You can change this rating only once. Make sure your new rating is correct before saving.
              </p>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor="edit-guest-rating-input"
                    className="block text-[11px] font-black uppercase tracking-wide text-black"
                  >
                    New starting rating
                  </label>
                  <Input
                    id="edit-guest-rating-input"
                    data-testid="edit-guest-rating-input"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={ratingInput}
                    onChange={(e) => {
                      setRatingInput(e.target.value);
                      if (ratingError) setRatingError(null);
                    }}
                    placeholder="e.g. 3.75"
                  />
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor="edit-guest-rating-confirm-input"
                    className="block text-[11px] font-black uppercase tracking-wide text-black"
                  >
                    Confirm new rating
                  </label>
                  <Input
                    id="edit-guest-rating-confirm-input"
                    data-testid="edit-guest-rating-confirm-input"
                    type="text"
                    inputMode="decimal"
                    autoComplete="off"
                    value={confirmRatingInput}
                    onChange={(e) => {
                      setConfirmRatingInput(e.target.value);
                      if (ratingError) setRatingError(null);
                    }}
                    placeholder="Re-enter new rating"
                  />
                </div>

                <p className="text-[11px] font-bold text-neutral-600">
                  Current: {currentStartingRatingLabel} · Valid range: {DUPR_MIN.toFixed(1)}–{DUPR_MAX.toFixed(1)}
                </p>
              </div>

              {ratingError ? (
                <p role="alert" className="text-xs font-bold text-red-700">
                  {ratingError}
                </p>
              ) : hasTypedRating && !isRatingValid ? (
                <p className="text-xs font-bold text-red-700">
                  Enter a rating between {DUPR_MIN.toFixed(1)} and {DUPR_MAX.toFixed(1)}.
                </p>
              ) : isRatingValid && hasTypedConfirm && !isRatingConfirmed ? (
                <p className="text-xs font-bold text-red-700">
                  Ratings do not match.
                </p>
              ) : null}

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setRatingStep("idle");
                    setRatingInput("");
                    setConfirmRatingInput("");
                    setRatingError(null);
                  }}
                  className="rounded-xl border-2 border-black bg-white hover:bg-neutral-100 px-3 py-2 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-all cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  data-testid="save-guest-rating-button"
                  disabled={!isRatingConfirmed}
                  onClick={handleRequestRatingConfirmation}
                  className="rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8e600] px-3 py-2 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:cursor-not-allowed disabled:shadow-none disabled:bg-neutral-200 disabled:text-neutral-500 disabled:border-neutral-400 transition-all cursor-pointer"
                >
                  Save Rating
                </button>
              </div>
            </div>
          ) : (
            <div
              data-testid="confirm-guest-rating-panel"
              className="rounded-xl border-2 border-black bg-[#fffdf5] p-3.5 space-y-3"
            >
              <div className="space-y-1">
                <p className="text-sm font-black text-black">
                  Change starting rating?
                </p>
                <p className="text-sm font-black text-black">
                  {currentStartingRatingLabel}{" "}
                  <span aria-hidden="true" className="text-neutral-500">→</span>{" "}
                  {parsedRating !== null ? formatDuprValue(parsedRating) : ""}
                </p>
                <p className="text-xs font-bold text-neutral-700">
                  You can only make this change once. It cannot be undone.
                </p>
              </div>

              {ratingError && (
                <p role="alert" className="text-xs font-bold text-red-700">
                  {ratingError}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row gap-2 pt-1">
                <button
                  type="button"
                  disabled={isSavingRating}
                  onClick={() => {
                    setRatingError(null);
                    setRatingStep("editing");
                  }}
                  className="sm:flex-1 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 px-3 py-2 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-50 transition-all cursor-pointer"
                >
                  Go back
                </button>
                <button
                  type="button"
                  data-testid="confirm-guest-rating-change-button"
                  disabled={isSavingRating}
                  onClick={handleConfirmRatingChange}
                  className="sm:flex-1 rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8e600] px-3 py-2 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] disabled:opacity-50 transition-all cursor-pointer"
                >
                  {isSavingRating ? "Saving…" : "Confirm rating change"}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="flex gap-2 justify-end pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={handleClose}
            disabled={isSaving || isSavingRating}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant={isRatingFlowActive ? "secondary" : "primary"}
            disabled={isSaving || isSavingRating || isRatingFlowActive || !name.trim()}
          >
            {isSaving ? "Saving…" : "Save Changes"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
