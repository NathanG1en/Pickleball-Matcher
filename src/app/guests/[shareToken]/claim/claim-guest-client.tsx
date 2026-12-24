"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { claimGuestProfileAction } from "@/app/actions/players";
import { Alert, Button } from "@/components/ui";
import { CloseButton } from "@/components/ui/close-button";

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function ClaimGuestClient({
  shareToken,
  guestName,
  guestRating,
  totalGames,
  groupCount,
  viewerUsername,
}: {
  readonly shareToken: string;
  readonly guestName: string;
  readonly guestRating: string;
  readonly totalGames: number;
  readonly groupCount: number;
  readonly viewerUsername: string | null;
}) {
  const router = useRouter();
  const [claiming, setClaiming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const guestProfileHref = `/guests/${encodeURIComponent(shareToken)}`;
  const claimPath = `/guests/${shareToken}/claim`;
  const signupHref = `/player-signup?next=${encodeURIComponent(claimPath)}`;
  const loginHref = `/player-login?next=${encodeURIComponent(claimPath)}`;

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
    router.push("/players");
    router.refresh();
  };

  const summaryParts = [
    `${guestRating} rating`,
    `${totalGames} ${totalGames === 1 ? "game" : "games"}`,
    ...(groupCount > 0 ? [`${groupCount} ${groupCount === 1 ? "group" : "groups"}`] : []),
  ];

  return (
    <section className="relative w-full max-w-md rounded-3xl border-[3px] border-black bg-surface p-6 sm:p-8 text-center space-y-5">
      <CloseButton
        href={guestProfileHref}
        ariaLabel="Back to guest profile"
        className="absolute right-4 top-4"
      />

      <div className="flex flex-col items-center gap-3 pt-1">
        <div
          aria-hidden="true"
          className="w-14 h-14 rounded-full border-2 border-black bg-neutral-300 text-neutral-900 font-display text-xl font-black flex items-center justify-center shrink-0 select-none"
        >
          {getInitials(guestName)}
        </div>
        <div className="space-y-1">
          <h1 className="font-display text-3xl font-black tracking-tight text-black leading-tight">
            Claim {guestName}
          </h1>
          <p className="text-xs font-bold text-neutral-600 tabular-nums">
            {summaryParts.join(" · ")}
          </p>
        </div>
      </div>

      {viewerUsername ? (
        <>
          <p className="text-sm font-bold text-neutral-700">
            Merge <span className="font-black text-black">{guestName}</span>&apos;s match history
            and group memberships into{" "}
            <span className="font-black text-black">@{viewerUsername}</span>. This combines your
            games and recalculates ratings.
          </p>

          {error && (
            <Alert variant="danger-soft" size="md">
              {error}
            </Alert>
          )}

          <div className="pt-1 space-y-3">
            <Button
              type="button"
              variant="primary"
              size="lg"
              disabled={claiming}
              onClick={handleClaim}
              className="w-full text-lg"
            >
              {claiming ? "Claiming…" : "Confirm Claim"}
            </Button>
            <Link
              href={guestProfileHref}
              className="block text-center text-sm font-bold text-neutral-600 underline hover:text-black"
            >
              View guest profile
            </Link>
          </div>
        </>
      ) : (
        <>
          <p className="text-sm font-bold text-neutral-700">
            Sign in or create an account to claim {guestName}&apos;s rating and match history and
            unlock Partner Chemistry, rating trends, and past sessions.
          </p>

          <div className="space-y-2.5 pt-1">
            <Link
              href={signupHref}
              className="block text-center w-full py-3 px-4 rounded-xl bg-accent hover:bg-accent-hover text-black border-2 border-black text-base font-bold shadow-[3px_3px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5"
            >
              Create Account &amp; Claim
            </Link>
            <Link
              href={loginHref}
              className="block text-center w-full py-3 px-4 rounded-xl bg-white hover:bg-neutral-50 text-black border-2 border-black text-base font-bold shadow-[3px_3px_0px_0px_#000] transition-[transform,background-color,box-shadow,border-color,color,opacity] hover:-translate-x-0.5 hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5"
            >
              Sign in to claim
            </Link>
          </div>

          <Link
            href={guestProfileHref}
            className="block text-center text-sm font-bold text-neutral-600 underline hover:text-black"
          >
            View guest profile
          </Link>
        </>
      )}
    </section>
  );
}
