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

interface GuestProfileActionsProps {
  readonly guestAccountId: string;
  readonly guestName: string;
  readonly shareToken: string;
  readonly isSignedIn: boolean;
  readonly organizableGroups: readonly OrganizableGroup[];
}

export function GuestProfileActions({
  guestAccountId,
  guestName,
  shareToken,
  isSignedIn,
  organizableGroups,
}: GuestProfileActionsProps) {
  const router = useRouter();
  const [selectedGroupId, setSelectedGroupId] = useState(organizableGroups[0]?.id ?? "");
  const [adding, setAdding] = useState(false);
  const [addedGroupId, setAddedGroupId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleCopyShareLink = async () => {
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
      // Fall back to clipboard if user cancels native share or share fails.
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Unable to copy link. Copy the URL from your browser address bar.");
    }
  };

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
    <div className="space-y-4">
      {organizableGroups.length > 0 && (
        <section className="rounded-3xl border-2 border-black bg-[#FFFDF7] p-5 space-y-3">
          <div className="space-y-1">
            <h2 className="text-base font-black text-black">Add to your group</h2>
            <p className="text-sm font-medium text-neutral-700">
              Add {guestName} to another group you organize so their rating stays synced across groups.
            </p>
          </div>
          {addedGroupId ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-black bg-[#ccff00] px-4 py-3">
              <span className="text-sm font-black text-black">
                Added {guestName} to your roster.
              </span>
              <Link
                href={`/g/${addedGroupId}`}
                className="inline-flex items-center rounded-xl border-2 border-black bg-white px-3 py-1.5 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] transition-transform active:translate-y-0.5"
              >
                Open Group →
              </Link>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row gap-2.5">
              <select
                aria-label="Select group"
                value={selectedGroupId}
                onChange={(e) => setSelectedGroupId(e.target.value)}
                className="flex-1 rounded-xl border-2 border-black bg-white px-3 py-2.5 text-sm font-bold text-black focus:outline-none"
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
                className="inline-flex items-center justify-center rounded-xl border-2 border-black bg-[#ccff00] px-4 py-2.5 text-sm font-black text-black shadow-[3px_3px_0px_0px_#000] transition-transform hover:-translate-y-0.5 active:translate-y-0.5 disabled:opacity-50"
              >
                {adding ? "Adding…" : "Add to Group"}
              </button>
            </div>
          )}
        </section>
      )}

      {!isSignedIn && (
        <section className="rounded-3xl border-2 border-black bg-[#FFFDF7] p-5 space-y-3">
          <div className="space-y-1">
            <h2 className="text-base font-black text-black">Is this you?</h2>
            <p className="text-sm font-medium text-neutral-700">
              Create a free account and share your <span className="font-bold text-black">@username</span> with
              your group organizer to link your games and unlock Partner Chemistry, full match history, and Training.
            </p>
          </div>
          <Link
            href="/player-signup"
            className="inline-flex items-center justify-center rounded-xl border-2 border-black bg-[#ccff00] px-4 py-2.5 text-sm font-black text-black shadow-[3px_3px_0px_0px_#000] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
          >
            Create Free Account
          </Link>
        </section>
      )}

      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={handleCopyShareLink}
          className="inline-flex items-center gap-2 rounded-xl border-2 border-black bg-white px-4 py-2 text-sm font-bold text-black shadow-[3px_3px_0px_0px_#000] transition-transform hover:-translate-y-0.5 active:translate-y-0.5"
        >
          {copied ? (
            <>
              <CheckIcon className="h-4 w-4" />
              <span>Link Copied</span>
            </>
          ) : (
            <>
              <ShareIcon className="h-4 w-4" />
              <span>Share Guest Profile</span>
            </>
          )}
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border-2 border-black bg-[#FFE5E5] px-3.5 py-2.5 text-xs font-bold text-black">
          {error}
        </p>
      )}
    </div>
  );
}
