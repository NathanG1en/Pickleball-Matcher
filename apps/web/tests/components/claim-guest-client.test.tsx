import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ClaimGuestClient } from "@/app/guests/[shareToken]/claim/claim-guest-client";
import { GuestClaimCard } from "@/components/players/guest-profile-actions";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/app/actions/players", () => ({
  addGuestAccountToGroupAction: vi.fn(),
  claimGuestProfileAction: vi.fn(),
}));

describe("ClaimGuestClient", () => {
  it("renders confirmation card for signed-in players", () => {
    const html = renderToStaticMarkup(
      <ClaimGuestClient
        shareToken="tok_abc123"
        guestName="Alex Guest"
        guestRating="3.50"
        totalGames={8}
        groupCount={2}
        viewerUsername="alex_p"
      />,
    );

    expect(html).toContain("Claim Alex Guest");
    expect(html).toContain("3.50 rating · 8 games · 2 groups");
    expect(html).toContain("@alex_p");
    expect(html).toContain("Confirm Claim");
    expect(html).toContain('href="/guests/tok_abc123"');
  });

  it("renders sign-up and sign-in links preserving /claim return path for signed-out visitors", () => {
    const html = renderToStaticMarkup(
      <ClaimGuestClient
        shareToken="tok_abc123"
        guestName="Alex Guest"
        guestRating="3.50"
        totalGames={1}
        groupCount={1}
        viewerUsername={null}
      />,
    );

    expect(html).toContain("3.50 rating · 1 game · 1 group");
    expect(html).toContain('href="/player-signup?next=%2Fguests%2Ftok_abc123%2Fclaim"');
    expect(html).toContain('href="/player-login?next=%2Fguests%2Ftok_abc123%2Fclaim"');
  });
});

describe("GuestClaimCard", () => {
  it("routes signed-out visitors through the dedicated /claim confirmation page", () => {
    const html = renderToStaticMarkup(
      <GuestClaimCard
        guestName="Alex Guest"
        shareToken="tok_abc123"
        viewerUsername={null}
      />,
    );

    expect(html).toContain('href="/player-signup?next=%2Fguests%2Ftok_abc123%2Fclaim"');
    expect(html).toContain('href="/player-login?next=%2Fguests%2Ftok_abc123%2Fclaim"');
    expect(html).not.toContain("claim=1");
  });

  it("renders inline Confirm Claim and Cancel buttons without an extra confirmation box", () => {
    const html = renderToStaticMarkup(
      <GuestClaimCard
        guestName="Alex Guest"
        shareToken="tok_abc123"
        viewerUsername="alex_p"
        autoConfirm
      />,
    );

    expect(html).toContain("Confirm Claim");
    expect(html).toContain("Cancel");
    expect(html).not.toContain("This combines your match history");
  });
});
