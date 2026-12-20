"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  addGuestAccountToGroupAction,
  claimGuestProfileAction,
} from "@/app/actions/players";
import { ShareGuestModal } from "@/components/players/share-guest-modal";
import { ShareIcon } from "@/components/ui/icons";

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
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label={`Share ${guestName}'s guest profile`}
        className="min-h-10 py-2 px-3.5 rounded-xl bg-white border-2 border-black font-bold text-sm leading-tight text-black shadow-[2px_2px_0px_0px_#000] hover:bg-neutral-100 active:translate-x-0.5 active:translate-y-0.5 transition-[transform,background-color,box-shadow,border-color,color,opacity] inline-flex items-center gap-1.5 cursor-pointer shrink-0"
      >
        <ShareIcon className="w-4 h-4 shrink-0" />
        <span>Share</span>
      </button>

      <ShareGuestModal
        isOpen={isOpen}
        onClose={() => setIsOpen(false)}
        guestName={guestName}
        shareToken={shareToken}
      />
    </>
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
            className="w-full rounded-xl border-2 border-black bg-white px-3 py-2 text-sm font-bold text-black focus:outline-none focus:ring-2 focus:ring-inset focus:ring-black/20"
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

export function GuestClaimCard({
  guestName,
  shareToken,
  viewerUsername,
  autoConfirm = false,
}: {
  readonly guestName: string;
  readonly shareToken: string;
  readonly viewerUsername: string | null;
  readonly autoConfirm?: boolean;
}) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(autoConfirm && Boolean(viewerUsername));
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const returnPath = `/guests/${shareToken}?claim=1`;
  const signupHref = `/player-signup?next=${encodeURIComponent(returnPath)}`;
  const loginHref = `/player-login?next=${encodeURIComponent(returnPath)}`;

  const handleClaim = async () => {
    if (claiming) return;
    setClaiming(true);
    setError(null);
    const result = await claimGuestProfileAction({ shareToken });
    if (!result.ok) {
      setError(result.error);
      setClaiming(false);
      return;
    }
    router.push(`/players/${encodeURIComponent(result.data.username)}`);
    router.refresh();
  };

  if (!viewerUsername) {
    return (
      <section className="rounded-2xl border-2 border-black bg-[#F4F4F5] p-5 space-y-3">
        <div className="space-y-1">
          <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
            Claim this profile
          </h2>
          <p className="text-xs font-bold text-neutral-600">
            Create an account or sign in to claim {guestName}&apos;s rating and match history and unlock Partner Chemistry, rating trends, and past sessions.
          </p>
        </div>
        <div className="space-y-2">
          <Link
            href={signupHref}
            className="inline-flex w-full items-center justify-center rounded-xl border-2 border-black bg-neutral-900 px-4 py-2.5 text-sm font-black text-white shadow-[2px_2px_0px_0px_#000] transition-transform hover:bg-black active:translate-y-0.5"
          >
            Create Account &amp; Claim
          </Link>
          <Link
            href={loginHref}
            className="inline-flex w-full items-center justify-center rounded-xl border-2 border-black bg-white px-4 py-2 text-xs font-black text-black shadow-[2px_2px_0px_0px_#000] transition-transform hover:bg-neutral-50 active:translate-y-0.5"
          >
            Already have an account? Sign in to claim
          </Link>
        </div>
      </section>
    );
  }

  return (
    <section className="rounded-2xl border-2 border-black bg-[#F4F4F5] p-5 space-y-3">
      <div className="space-y-1">
        <h2 className="font-subtitle text-sm sm:text-base font-extrabold text-black">
          Claim this profile
        </h2>
        <p className="text-xs font-bold text-neutral-600">
          Merge {guestName}&apos;s games and group memberships into{" "}
          <span className="text-black">@{viewerUsername}</span>.
        </p>
      </div>

      {confirming ? (
        <div className="space-y-2 rounded-xl border-2 border-black bg-white p-3">
          <p className="text-xs font-bold text-neutral-800">
            Claim <span className="font-black text-black">{guestName}</span> as{" "}
            <span className="font-black text-black">@{viewerUsername}</span>? This combines your match history and recalculates ratings.
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={claiming}
              onClick={handleClaim}
              className="flex-1 inline-flex items-center justify-center rounded-xl border-2 border-black bg-neutral-900 px-3 py-2 text-xs font-black text-white shadow-[2px_2px_0px_0px_#000] hover:bg-black active:translate-y-0.5 disabled:opacity-50 cursor-pointer"
            >
              {claiming ? "Claiming…" : "Confirm Claim"}
            </button>
            <button
              type="button"
              disabled={claiming}
              onClick={() => {
                setConfirming(false);
                setError(null);
              }}
              className="inline-flex items-center justify-center rounded-xl border-2 border-black bg-white px-3 py-2 text-xs font-bold text-black hover:bg-neutral-50 disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          className="inline-flex w-full items-center justify-center rounded-xl border-2 border-black bg-neutral-900 px-4 py-2.5 text-sm font-black text-white shadow-[2px_2px_0px_0px_#000] transition-transform hover:bg-black active:translate-y-0.5 cursor-pointer"
        >
          Claim Profile
        </button>
      )}

      {error && (
        <p role="alert" className="rounded-xl border-2 border-red-500 bg-red-50 px-3 py-2 text-xs font-bold text-red-700">
          {error}
        </p>
      )}
    </section>
  );
}
