"use client";

import { useState } from "react";
import { ShareIcon } from "@/components/ui/icons";
import { ShareQrModal } from "@/components/ui/share-qr-modal";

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
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shareUrl = origin ? `${origin}/g/${groupId}/join` : `/g/${groupId}/join`;

  return (
    <ShareQrModal
      isOpen={isOpen}
      onClose={onClose}
      titleId="share-group-title"
      title={groupName}
      badgeLabel="Share Group"
      description="Invite players to join. Anyone with the link or QR code can join even if the group is private."
      shareUrl={shareUrl}
      shareTitle={`Join ${groupName}`}
      shareText={`Join our pickleball group "${groupName}" on Pickleball Matcher!`}
      qrCaption="Scan with phone camera to join"
      inputId="share-group-url-input"
      inputAriaLabel="Share group link"
      footerNote="New players can sign in, create an account, or join as a guest right away."
    />
  );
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
