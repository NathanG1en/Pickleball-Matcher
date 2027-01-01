"use client";

import React, { useId } from "react";
import { Modal } from "./modal";
import { Button } from "./button";

export interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title?: React.ReactNode;
  description: React.ReactNode;
  confirmText?: string;
  cancelText?: string;
  confirmVariant?: "danger" | "primary";
  disabled?: boolean;
  confirmDataTestId?: string;
  cancelDataTestId?: string;
  /** Test id for the dialog body, for flows that need to assert its contents. */
  dataTestId?: string;
}

export function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title = "Are you sure?",
  description,
  confirmText = "Confirm",
  cancelText = "Cancel",
  confirmVariant = "danger",
  disabled = false,
  confirmDataTestId,
  cancelDataTestId,
  dataTestId,
}: ConfirmDialogProps) {
  const titleId = useId();
  const descId = useId();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      role="alertdialog"
      ariaLabelledBy={title ? titleId : undefined}
      ariaDescribedBy={descId}
      showCloseButton={false}
      closeOnBackdropClick={!disabled}
      closeOnEscape={!disabled}
    >
      <div className="space-y-4" data-testid={dataTestId}>
        {title && (
          <h3 id={titleId} className="font-display text-2xl font-black uppercase tracking-tight text-black">
            {title}
          </h3>
        )}
        <div id={descId} className="text-sm font-bold text-neutral-700">
          {description}
        </div>
        <div className="flex gap-3 justify-end pt-2">
          <Button
            type="button"
            variant="outline"
            onClick={onClose}
            disabled={disabled}
            data-testid={cancelDataTestId}
            className="text-sm"
          >
            {cancelText}
          </Button>
          <Button
            type="button"
            variant={confirmVariant}
            onClick={onConfirm}
            disabled={disabled}
            data-testid={confirmDataTestId}
            className="text-sm"
          >
            {confirmText}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

