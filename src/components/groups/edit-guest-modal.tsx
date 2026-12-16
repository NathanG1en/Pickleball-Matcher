"use client";

import React, { useState } from "react";
import { Button, CustomDropdown, Input, Label, Modal } from "@/components/ui";
import { updatePlayerAction } from "@/app/actions/players";
import { DUPR_MAX, DUPR_MIN, formatDupr, formatDuprValue, normalizeInitialRating } from "@/lib/domain/rating-display";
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

export interface EditGuestModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly guestPlayer: PlayerRecord | null;
  readonly groupId: string;
  readonly initialFocus?: "name" | "gender";
  readonly onGuestUpdated?: (updatedName: string, updatedGender?: "male" | "female") => void;
}

export function EditGuestModal({
  isOpen,
  onClose,
  guestPlayer,
  groupId,
  initialFocus = "name",
  onGuestUpdated,
}: EditGuestModalProps) {
  if (!isOpen || !guestPlayer) return null;

  return (
    <EditGuestModalContent
      onClose={onClose}
      guestPlayer={guestPlayer}
      groupId={groupId}
      initialFocus={initialFocus}
      onGuestUpdated={onGuestUpdated}
    />
  );
}

function EditGuestModalContent({
  onClose,
  guestPlayer,
  groupId,
  initialFocus = "name",
  onGuestUpdated,
}: {
  readonly onClose: () => void;
  readonly guestPlayer: PlayerRecord;
  readonly groupId: string;
  readonly initialFocus?: "name" | "gender";
  readonly onGuestUpdated?: (updatedName: string, updatedGender?: "male" | "female") => void;
}) {
  const [name, setName] = useState(guestPlayer.name);
  const [gender, setGender] = useState<"male" | "female">(
    guestPlayer.gender === "female" ? "female" : "male",
  );
  const [isEditingRating, setIsEditingRating] = useState(false);
  const [ratingInput, setRatingInput] = useState("");
  const [confirmRatingInput, setConfirmRatingInput] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ratingAlreadyEdited = Boolean(guestPlayer.initialRatingEdited);
  const currentStartingRatingLabel = formatDupr(guestPlayer.initialRating);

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
    const trimmed = name.trim();
    if (!trimmed) {
      setError("Guest name cannot be empty.");
      return;
    }

    if (isEditingRating) {
      if (parsedRating === null) {
        setError(`Enter a starting rating between ${DUPR_MIN.toFixed(1)} and ${DUPR_MAX.toFixed(1)}.`);
        return;
      }
      if (!isRatingConfirmed || parsedConfirmRating === null) {
        setError("Type the new starting rating twice to confirm.");
        return;
      }
    }

    if (trimmed === guestPlayer.name && gender === guestPlayer.gender && !isEditingRating) {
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
        ...(isEditingRating && parsedRating !== null && parsedConfirmRating !== null
          ? {
              initialRating: parsedRating,
              confirmInitialRating: parsedConfirmRating,
            }
          : {}),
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

  const handleClose = () => {
    setError(null);
    onClose();
  };

  const isSubmitDisabled =
    isSaving || !name.trim() || (isEditingRating && !isRatingConfirmed);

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

        {/* One-Time Starting Rating Section */}
        <div className="space-y-1.5">
          <Label>Starting Rating</Label>
          {ratingAlreadyEdited ? (
            <div
              data-testid="starting-rating-locked-notice"
              className="rounded-xl border-2 border-black bg-neutral-100 p-3 space-y-1"
            >
              <p className="text-sm font-black text-black">
                Current: {currentStartingRatingLabel}
              </p>
              <p className="text-xs font-bold text-neutral-600">
                Already edited once. Starting rating can no longer be changed.
              </p>
            </div>
          ) : !isEditingRating ? (
            <div className="rounded-xl border-2 border-black bg-white p-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-black text-black">
                  Current: {currentStartingRatingLabel}
                </p>
                <p className="text-xs font-bold text-neutral-600">
                  One-time edit available.
                </p>
              </div>
              <button
                type="button"
                data-testid="edit-guest-rating-toggle"
                onClick={() => {
                  setIsEditingRating(true);
                  setRatingInput("");
                  setConfirmRatingInput("");
                  setError(null);
                }}
                className="shrink-0 rounded-xl border-2 border-black bg-white hover:bg-neutral-100 px-3 py-1.5 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-[1px] active:translate-y-[1px] transition-all cursor-pointer"
              >
                Edit Once
              </button>
            </div>
          ) : (
            <div
              data-testid="edit-guest-rating-panel"
              className="rounded-xl border-2 border-black bg-[#fef9c3] p-3 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs font-bold text-black leading-snug">
                  <strong>One-time action:</strong> You can only change this guest&apos;s starting rating once. Type the new rating ({DUPR_MIN.toFixed(1)}–{DUPR_MAX.toFixed(1)}) twice to confirm.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setIsEditingRating(false);
                    setRatingInput("");
                    setConfirmRatingInput("");
                    setError(null);
                  }}
                  className="shrink-0 text-xs font-black text-black underline underline-offset-2 hover:text-neutral-700 cursor-pointer"
                >
                  Cancel
                </button>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="edit-guest-rating-input"
                  className="block text-[11px] font-black uppercase tracking-wide text-black"
                >
                  New Starting Rating (Current: {currentStartingRatingLabel})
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
                    if (error) setError(null);
                  }}
                  placeholder="e.g. 3.75"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="edit-guest-rating-confirm-input"
                  className="block text-[11px] font-black uppercase tracking-wide text-black"
                >
                  Confirm Starting Rating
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
                    if (error) setError(null);
                  }}
                  placeholder="Re-type the same rating"
                />
              </div>

              {hasTypedRating && !isRatingValid && (
                <p className="text-xs font-bold text-red-700">
                  Enter a rating between {DUPR_MIN.toFixed(1)} and {DUPR_MAX.toFixed(1)}.
                </p>
              )}
              {isRatingValid && hasTypedConfirm && !isRatingConfirmed && (
                <p className="text-xs font-bold text-red-700">
                  Ratings do not match. Type the same rating in both fields.
                </p>
              )}
              {isRatingConfirmed && parsedRating !== null && (
                <p className="text-xs font-bold text-emerald-800">
                  Confirmed: starting rating will change to {formatDuprValue(parsedRating)} (cannot be edited again).
                </p>
              )}
            </div>
          )}
        </div>

        <div className="flex gap-2 justify-end pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={handleClose}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            variant="primary"
            disabled={isSubmitDisabled}
          >
            {isSaving ? "Saving…" : "Save Changes"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
