"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeDisplay } from "@/components/groups/qr-code";
import { CheckIcon, CopyIcon } from "@/components/ui/icons";
import { CloseButton } from "@/components/ui/close-button";
import { useDialogFocusTrap } from "@/components/ui/use-dialog-focus-trap";

async function copyShareText(text: string, fallbackInputId?: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  try {
    const input = fallbackInputId
      ? (document.getElementById(fallbackInputId) as HTMLInputElement | null)
      : null;
    if (input) {
      input.focus();
      input.select();
      input.setSelectionRange(0, text.length);
      if (document.execCommand("copy")) return true;
    }
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export interface ShareQrModalProps {
  readonly isOpen: boolean;
  readonly onClose: () => void;
  readonly titleId: string;
  readonly title: string;
  readonly description: string;
  readonly badgeLabel?: string;
  readonly shareUrl: string;
  readonly shareTitle: string;
  readonly shareText: string;
  readonly qrCaption: string;
  readonly inputId: string;
  readonly inputAriaLabel: string;
  readonly inputClassName?: string;
  readonly containerBgClassName?: string;
  readonly copyButtonClassName?: string;
  readonly footerNote?: string;
}

export function ShareQrModal({
  isOpen,
  onClose,
  titleId,
  title,
  description,
  badgeLabel,
  shareUrl,
  shareTitle,
  shareText,
  qrCaption,
  inputId,
  inputAriaLabel,
  inputClassName = "bg-neutral-50 shadow-[2px_2px_0px_0px_#000]",
  containerBgClassName = "bg-surface",
  copyButtonClassName = "bg-accent hover:bg-accent-hover text-black",
  footerNote,
}: ShareQrModalProps) {
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, isOpen);
  const canNativeShare = typeof navigator !== "undefined" && typeof navigator.share === "function";

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopy = async () => {
    const ok = await copyShareText(shareUrl, inputId);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleNativeShare = async () => {
    if (!navigator.share) {
      await handleCopy();
      return;
    }
    try {
      await navigator.share({
        title: shareTitle,
        text: shareText,
        url: shareUrl,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      await handleCopy();
    }
  };

  const modalContent = (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className={`relative w-full max-w-sm rounded-3xl border-[3px] border-black ${containerBgClassName} p-6 text-center text-black sm:p-7 space-y-4 focus:outline-none`}
      >
        <CloseButton
          onClick={onClose}
          ariaLabel="Close share dialog"
          className="absolute top-4 right-4"
        />

        <div className="space-y-1 pr-6 text-left">
          {badgeLabel && (
            <span className="inline-block px-2 py-0.5 rounded-full text-xs font-bold bg-accent border-2 border-black">
              {badgeLabel}
            </span>
          )}
          <h2 id={titleId} className="font-display text-2xl sm:text-3xl font-black tracking-tight text-black">
            {title}
          </h2>
          <p className="text-xs font-bold text-neutral-600">{description}</p>
        </div>

        <div className="flex flex-col items-center justify-center py-2 space-y-2">
          <QRCodeDisplay url={shareUrl} size={190} />
          <p className="text-xs font-bold text-neutral-700">{qrCaption}</p>
        </div>

        <div className="space-y-2">
          <div className="flex items-stretch gap-2">
            <input
              id={inputId}
              type="text"
              readOnly
              value={shareUrl}
              aria-label={inputAriaLabel}
              className={`flex-1 min-w-0 px-3 py-2 text-base font-bold border-2 border-black rounded-xl focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20 select-all text-neutral-800 ${inputClassName}`}
            />
            <button
              type="button"
              onClick={handleCopy}
              className={`inline-flex items-center gap-1.5 shrink-0 px-3.5 py-2 rounded-xl border-2 border-black font-bold text-sm shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer ${copyButtonClassName}`}
            >
              {copied ? (
                <>
                  <CheckIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <CopyIcon className="h-3.5 w-3.5 shrink-0" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>

          {canNativeShare && (
            <button
              type="button"
              onClick={handleNativeShare}
              className="w-full py-2 px-3 rounded-xl bg-white hover:bg-neutral-50 text-black border-2 border-black font-bold text-sm shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
            >
              Share via Apps…
            </button>
          )}
        </div>

        {footerNote && (
          <p className="text-xs font-semibold text-neutral-600 leading-tight">{footerNote}</p>
        )}
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}
