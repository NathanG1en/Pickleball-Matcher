"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { addGuestAccountToGroupAction } from "@/app/actions/players";
import { CheckIcon, ShareIcon } from "@/components/ui/icons";

interface OrganizableGroup {
  readonly id: string;
  readonly name: string;
}

export function GuestShareButton({
  guestName,
  shareToken,
}: {
  readonly guestName: string;
  readonly shareToken: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const url = `${window.location.origin}/guests/${shareToken}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: `${guestName} · Guest Profile`,
          url,
        });
        return;
      }
    } catch {
      // Fall back to clipboard if native share is cancelled or unavailable.
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard unavailable
    }
  };

  return (
    <button
      type="button"
      onClick={handleShare}
      aria-label={`Share ${guestName}'s guest profile`}
      className="min-h-10 py-2 px-3.5 rounded-xl bg-white border-2 border-black font-bold text-sm leading-tight text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 transition-all inline-flex items-center gap-1.5 cursor-pointer shrink-0"
    >
      {copied ? (
        <>
          <CheckIcon className="w-4 h-4 shrink-0" />
          <span>Copied</span>
        </>
      ) : (
        <>
          <ShareIcon className="w-4 h-4 shrink-0" />
          <span>Share</span>
        </>
      )}
    </button>
  );
}

export function GuestAddToGroupCard({
  guestAccountId,
  guestName,
  organizableGroups,
}: {
  readonly guestAccountId: string;
  readonly guestName: string;
  readonly organizableGroups: readonly OrganizableGroup[];
}) {
  const router = useRouter();
  const [selectedGroupId, setSelectedGroupId] = useState(organizableGroups[0]?.id ?? "");
  const [adding, setAdding] = useState(false);
  const [addedGroupId, setAddedGroupId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (organizableGroups.length === 0) return null;

  const handleAddToGroup = async () => {
    if (!selectedGroupId || adding) return;
    setAdding(true);
    setError(null);
    const result = await addGuestAccountToGroupAction({
      groupId: selectedGroupId,
      guestAccountId,
    });
    setAdding(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setAddedGroupId(selectedGroupId);
    router.refresh();
  };

  return (
    <section className="rounded-2xl border-2 border-black bg-[#F4F4F5] p-5 space-y-3">
      <div className="space-y-1">
        <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
          Add to your group
        </h2>
        <p className="text-xs font-bold text-neutral-600">
          Add {guestName} to another group you organize so their rating stays synced across groups.
        </p>
      </div>
      {addedGroupId ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-black bg-neutral-200 px-3.5 py-2.5">
          <span className="text-xs font-black text-black">
            Added {guestName} to your roster.
          </span>
          <Link
            href={`/g/${addedGroupId}`}
            className="inline-flex items-center rounded-lg border-2 border-black bg-white px-3 py-1 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] transition-transform active:translate-y-0.5"
          >
            Open Group →
          </Link>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <select
            aria-label="Select group"
            value={selectedGroupId}
            onChange={(e) => setSelectedGroupId(e.target.value)}
            className="w-full rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold text-black focus:outline-none"
          >
            {organizableGroups.map((group) => (
              <option key={group.id} value={group.id}>
                {group.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={adding || !selectedGroupId}
            onClick={handleAddToGroup}
            className="inline-flex items-center justify-center rounded-xl border-2 border-black bg-neutral-900 px-4 py-2 text-sm font-black text-white shadow-[2px_2px_0px_0px_#000] transition-transform hover:bg-black active:translate-y-0.5 disabled:opacity-50 cursor-pointer"
          >
            {adding ? "Adding…" : "Add to Group"}
          </button>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-xl border-2 border-black bg-neutral-200 px-3 py-2 text-xs font-bold text-black">
          {error}
        </p>
      )}
    </section>
  );
}
