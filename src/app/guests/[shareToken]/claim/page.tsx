import type { Metadata } from "next";
import { formatDupr } from "@/lib/domain/rating-display";
import { loadGuestProfileData } from "../load-guest-profile";
import { ClaimGuestClient } from "./claim-guest-client";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: "Claim Guest Profile | Pickleball Matcher",
    robots: {
      index: false,
      follow: false,
    },
  };
}

export default async function ClaimGuestPage({
  params,
}: {
  params: Promise<{ shareToken: string }>;
}) {
  const { shareToken } = await params;
  const { repository, guest, activeGuestGroups, stats, viewerAccountId } =
    await loadGuestProfileData(shareToken);

  const viewerAccount = viewerAccountId
    ? await repository.getPlayerAccount(viewerAccountId)
    : null;

  const groupCount = activeGuestGroups.length;
  const totalGames = stats.wins + stats.losses;

  return (
    <main className="min-h-dvh p-4 sm:p-6 flex items-center justify-center text-black">
      <ClaimGuestClient
        shareToken={guest.shareToken}
        guestName={guest.name}
        guestRating={formatDupr(guest.rating)}
        totalGames={totalGames}
        groupCount={groupCount}
        viewerUsername={viewerAccount?.username ?? null}
      />
    </main>
  );
}
