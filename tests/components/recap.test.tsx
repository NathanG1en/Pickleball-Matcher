import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import React from "react";
import RecapPage from "@/app/recap/page";
import PlayerProfilePage from "@/app/players/(own)/page";
import { RecapBook } from "@/components/recap/recap-book";
import { RecapChapterPage } from "@/components/recap/recap-pages";
import * as actionContext from "@/app/actions/action-context";
import { setActionRepository } from "@/app/actions/action-context";
import { buildPlayerRecap } from "@/lib/recap/recap-engine";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";

class NotFoundError extends Error {}

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(),
  notFound: vi.fn(() => {
    throw new NotFoundError("NEXT_HTTP_ERROR_FALLBACK;404");
  }),
}));

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return { ...actual, getActivePlayerAccountId: vi.fn(), requirePlayer: vi.fn() };
});

// Keep real preview usernames out of tests: allow one made-up player instead.
vi.mock("@/lib/recap/access", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/recap/access")>();
  return { ...actual, canViewRecap: (username: string | null | undefined) => username === "kitchen_queen" };
});

const account = (id: string, username: string, name: string) => ({
  id,
  username,
  name,
  isPublic: true,
  passwordHash: "hash",
  skillLevel: "intermediate" as const,
  initialRating: 1000,
  createdAt: new Date(),
});

function seed() {
  setActionRepository(
    new InMemoryRepositories({
      playerAccounts: [
        account("usr_preview", "kitchen_queen", "Robin"),
        account("usr_other", "baseline_bandit", "Taylor"),
        account("usr_partner", "lob_wizard", "Jordan"),
      ],
      synergies: [
        { accountId1: "usr_partner", accountId2: "usr_preview", matchesPlayed: 9, wins: 7, synergyScore: 21, updatedAt: new Date() },
      ],
    }),
  );
}

describe("Pickleball Recap", () => {
  beforeEach(seed);

  afterEach(() => {
    setActionRepository(null);
    vi.clearAllMocks();
  });

  it("returns 404 when signed out", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(null);
    await expect(RecapPage()).rejects.toBeInstanceOf(NotFoundError);
  });

  it("returns 404 for a signed-in player outside the preview allowlist", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_other");
    await expect(RecapPage()).rejects.toBeInstanceOf(NotFoundError);
  });

  it("renders the book with the cover, year intro and chemistry partner for an allowed player", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_preview");
    const html = renderToStaticMarkup(await RecapPage());

    expect(html).toContain("Robin&#x27;s");
    expect(html).toContain("2026");
    expect(html).toContain("Ready for 2026 on court");
    expect(html).toContain("Your highest chemistry partner");
    expect(html).toContain("Jordan");
    expect(html).toContain("@lob_wizard");
    expect(html).toContain("+21% Synergy");
    expect(html).toContain("9 matches together");
    expect(html).toContain('data-testid="recap-popup"');
  });

  it("starts on the cover with only the cover readable and renders the story progress bar", () => {
    const emptyRecap = buildPlayerRecap({
      year: 2026,
      playerName: "Robin",
      accountId: "usr_preview",
      matches: [],
      chemistryPartner: null,
    });
    const html = renderToStaticMarkup(
      <RecapBook year={2026} playerName="Robin" recapPages={emptyRecap.pages} />,
    );
    expect(html).toContain('data-testid="recap-progress"');
    expect(html.match(/scaleX\(0\)/g)?.length).toBe(emptyRecap.pages.length + 1);
    expect(html).toMatch(/<section aria-label="Cover" aria-hidden="false"/);
    expect(html).toMatch(/<section aria-label="Page 1" aria-hidden="true" inert=""/);
    expect(html).toContain(">Open<");
    expect(html).toMatch(/aria-label="Cover"[^>]*data-current="true"/);
    expect(html).not.toMatch(/aria-label="Page 2"[^>]*data-current="true"/);
    expect(html).toContain("No chemistry partner yet");
  });

  it("offers a pause toggle for the auto page turn, starting unpaused", () => {
    const html = renderToStaticMarkup(<RecapBook year={2026} playerName="Robin" recapPages={[]} />);
    expect(html).toMatch(/<button[^>]*aria-pressed="false"[^>]*aria-label="Pause auto page turn"/);
    expect(html).not.toContain("Resume auto page turn");
    expect(html).not.toContain('data-paused="true"');
  });

  it("shows the two-ball rally above the year stats only when there are matches", () => {
    const yearIntro = {
      kind: "year-intro",
      key: "year-intro",
      label: "Your Year",
      headline: "You lived on the court in 2026",
      subtitle: "12 matches across 3 sessions.",
      totalMatches: 12,
      wins: 7,
      losses: 5,
      ties: 0,
      winRatePercent: 58,
      totalSessions: 3,
      ratingDeltaDupr: "+0.020",
      hasMatches: true,
    } as const;
    const withMatches = renderToStaticMarkup(<RecapChapterPage page={yearIntro} pageNumber={1} />);
    expect(withMatches).toContain('data-testid="recap-rally"');
    expect(withMatches.match(/recap-rally-ball-x/g)?.length).toBe(2);
    expect(withMatches).toContain("recap-rally-paddle-left");
    expect(withMatches).toContain("recap-rally-paddle-right");
    expect(withMatches.indexOf("recap-rally")).toBeLessThan(withMatches.indexOf("Matches Played"));
    expect(withMatches).toMatch(/<button[^>]*aria-label="Replay rally"/);
    expect(withMatches).toContain("TAP TO REPLAY");

    const empty = renderToStaticMarkup(
      <RecapChapterPage page={{ ...yearIntro, totalMatches: 0, wins: 0, losses: 0, hasMatches: false }} pageNumber={1} />,
    );
    expect(empty).not.toContain("recap-rally");
    expect(empty).toContain("Court is open");
  });

  it("shows the profile entry point only to allowed players", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_preview");
    expect(renderToStaticMarkup(await PlayerProfilePage())).toContain('href="/recap"');

    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_other");
    expect(renderToStaticMarkup(await PlayerProfilePage())).not.toContain('href="/recap"');
  });
});
