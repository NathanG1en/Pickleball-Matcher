"use client";

import { ShareQrModal } from "@/components/ui/share-qr-modal";

export function ShareGuestModal({
  isOpen,
  onClose,
  guestName,
  shareToken,
}: {
  isOpen: boolean;
  onClose: () => void;
  guestName: string;
  shareToken: string;
}) {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const shareUrl = origin ? `${origin}/guests/${shareToken}` : `/guests/${shareToken}`;

  return (
    <ShareQrModal
      isOpen={isOpen}
      onClose={onClose}
      titleId="share-guest-title"
      title={`Share ${guestName}`}
      description={`Send this link to ${guestName} so they can claim this profile into their own account, or share it with another organizer.`}
      shareUrl={shareUrl}
      shareTitle={`${guestName} · Guest Profile`}
      shareText={`View ${guestName}'s guest profile on Pickleball Matcher`}
      qrCaption="Scan with phone camera to open"
      inputId="share-guest-url-input"
      inputAriaLabel="Share guest profile link"
      inputClassName="bg-white"
      containerBgClassName="bg-zinc-100"
      copyButtonClassName="bg-neutral-900 hover:bg-black text-white"
    />
  );
}
