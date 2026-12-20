"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeDisplay } from "./qr-code";
import { CheckIcon, CopyIcon, ShareIcon, XIcon } from "@/components/ui/icons";
import { useDialogFocusTrap } from "@/components/ui/use-dialog-focus-trap";

export function ShareGroupModal({
  isOpen,
  onClose,
  groupId,
  groupName,
}: {
  isOpen: boolean;
  onClose: () => void;
  groupId: string;
  groupName: string;
}) {
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocusTrap(dialogRef, isOpen);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shareUrl = origin ? `${origin}/g/${groupId}/join` : `/g/${groupId}/join`;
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
    let ok = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(shareUrl);
        ok = true;
      } catch {
        // Fall through to execCommand fallback
      }
    }
    if (!ok) {
      try {
        const input = document.getElementById("share-group-url-input") as HTMLInputElement | null;
        if (input) {
          input.focus();
          input.select();
          input.setSelectionRange(0, shareUrl.length);
          ok = document.execCommand("copy");
        }
      } catch {
        ok = false;
      }
    }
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
        title: `Join ${groupName}`,
        text: `Join our pickleball group "${groupName}" on Pickleball Matcher!`,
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
      aria-labelledby="share-group-title"
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/55 p-4 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="relative w-full max-w-sm rounded-3xl border-[3px] border-black bg-[#FFFDF7] p-6 text-center text-black sm:p-7 space-y-4 focus:outline-none"
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close share dialog"
          className="absolute top-4 right-4 flex h-11 w-11 items-center justify-center rounded-xl border-2 border-black bg-white text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] cursor-pointer"
        >
          <XIcon className="h-4 w-4" />
        </button>

        <div className="space-y-1 pr-6 text-left">
          <span className="inline-block px-2 py-0.5 rounded-full text-xs font-bold bg-[#ccff00] border-2 border-black">
            Share Group
          </span>
          <h2 id="share-group-title" className="font-display text-2xl sm:text-3xl font-black tracking-tight text-black">
            {groupName}
          </h2>
          <p className="text-xs font-bold text-neutral-600">
            Invite players to join. Anyone with the link or QR code can join even if the group is private.
          </p>
        </div>

        {/* QR Code Container */}
        <div className="flex flex-col items-center justify-center py-2 space-y-2">
          <QRCodeDisplay url={shareUrl} size={190} />
          <p className="text-xs font-bold text-neutral-700">
            Scan with phone camera to join
          </p>
        </div>

        {/* Copy Link Input & Button */}
        <div className="space-y-2">
          <div className="flex items-stretch gap-2">
            <input
              id="share-group-url-input"
              type="text"
              readOnly
              value={shareUrl}
              aria-label="Share group link"
              className="flex-1 min-w-0 px-3 py-2 text-base font-bold border-2 border-black rounded-xl bg-neutral-50 shadow-[2px_2px_0px_0px_#000] focus:outline-none select-all text-neutral-800"
            />
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 shrink-0 px-3.5 py-2 rounded-xl bg-[#ccff00] hover:bg-[#b8eb00] text-black border-2 border-black font-bold text-sm shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] cursor-pointer"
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

        <p className="text-xs font-semibold text-neutral-600 leading-tight">
          New players can sign in, create an account, or join as a guest right away.
        </p>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(modalContent, document.body) : modalContent;
}

export function ShareGroupButton({
  groupId,
  groupName,
  className = "",
}: {
  groupId: string;
  groupName: string;
  className?: string;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Share group link and QR code"
        className={`min-h-11 py-2 px-3.5 rounded-xl bg-white border-2 border-black font-bold text-sm leading-tight text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-50 active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] flex items-center gap-1.5 cursor-pointer ${className}`}
      >
        <ShareIcon className="w-4 h-4 shrink-0 stroke-[2.5]" />
        <span>Share</span>
      </button>

      <ShareGroupModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        groupId={groupId}
        groupName={groupName}
      />
    </>
  );
}
