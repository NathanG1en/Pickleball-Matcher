import { notFound } from "next/navigation";
import { RecapBook } from "@/components/recap/recap-book";
import type { RecapPageData } from "@/lib/recap/recap-engine";

// Fictional data only. This route never loads a player's recap or bypasses its access gate.
const pages: readonly RecapPageData[] = [
  {
    kind: "year-intro", key: "year-intro", label: "Your Year",
    headline: "You lived on the court in 2026", subtitle: "148 matches, 65% wins — you brought serious heat this season.",
    totalMatches: 148, wins: 96, losses: 52, ties: 0, winRatePercent: 65,
    totalSessions: 32, ratingDeltaDupr: "+0.450", hasMatches: true,
  },
  {
    kind: "partner", key: "partner", label: "Partner", headline: "Your partner in crime", subtitle: "",
    partnerName: "Jordan", partnerUsername: "lob_wizard", avatarColor: "lime", avatarIcon: null,
    matchesTogether: 24, winRateTogether: 75, synergyPercent: 21, bestWinRatePartner: null,
  },
  {
    kind: "personality", key: "personality", label: "Personality", archetype: "The Social Butterfly",
    headline: "Everyone knows your name.",
    description: "Different partners. Familiar faces. You made every session feel like a reunion.",
    traits: ["Connector", "Regular", "Team player"],
  },
  {
    kind: "rating-journey", key: "rating-journey", label: "Rating", arcTitle: "Quiet Progress",
    headline: "Quiet Progress", subtitle: "No flash, just steady upward movement every time you stepped on court.",
    startDupr: "3.20", endDupr: "3.65", peakDupr: "3.70", deltaDupr: "+0.45",
    points: [1000, 1010, 1002, 1020, 1030, 1025, 1040],
  },
  {
    kind: "wrap", key: "wrap", label: "Wrap", headline: "That's a wrap", playerName: "Robin", year: 2026,
    archetype: "The Social Butterfly", totalMatches: 148, winRatePercent: 65,
    topPartnerName: "Jordan", ratingHighlight: "3.65 DUPR",
    shareText: "Sample recap: Robin played 148 matches in 2026, with a 65% win rate.",
  },
];

export default function RecapDesignPreview() {
  if (process.env.NODE_ENV !== "development") notFound();
  return (
    <main className="p-4 pb-8">
      <p className="recap-reader-width mx-auto mb-3 text-xs">Design preview · sample data</p>
      <RecapBook year={2026} playerName="Robin" recapPages={pages} />
    </main>
  );
}
