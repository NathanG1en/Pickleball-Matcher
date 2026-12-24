import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { FindPlayerList } from "@/components/players/find-player-list";
import FindPlayersPage from "@/app/players/find/page";
import PlayerPublicProfilePage from "@/app/players/[username]/page";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import * as actionContext from "@/app/actions/action-context";
import type { PlayerAccountRecord } from "@/lib/domain/types";
import { toFindPlayerSummaries } from "@/lib/players/find-player-summary";
import { setTestDependencies } from "@/lib/server/dependencies";

const mockRedirect = vi.fn((url: string) => {
  throw new Error(`REDIRECT:${url}`);
});

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
    back: vi.fn(),
  }),
  redirect: (url: string) => mockRedirect(url),
  notFound: vi.fn(),
}));

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return {
    ...actual,
    getActivePlayerAccountId: vi.fn(),
  };
});

describe("Find Players", () => {
  const publicPlayer: PlayerAccountRecord = {
    id: "usr_pub",
    username: "pickle_ace",
    name: "Alex Champion",
    gender: "female",
    isPublic: true,
    passwordHash: "hash1",
    skillLevel: "intermediate",
    initialRating: 1000,
    rating: 1050,
    createdAt: new Date(),
  };

  const privatePlayer: PlayerAccountRecord = {
    id: "usr_priv",
    username: "stealth_drop",
    name: "Sam Secret",
    gender: "male",
    isPublic: false,
    passwordHash: "hash2",
    skillLevel: "advanced",
    initialRating: 1200,
    rating: 1240,
    createdAt: new Date(),
  };

  const groupMemberPlayer: PlayerAccountRecord = {
    id: "usr_grp",
    username: "club_regular",
    name: "Casey Club",
    gender: "female",
    isPublic: true,
    passwordHash: "hash3",
    skillLevel: "intermediate",
    initialRating: 1100,
    rating: 1150,
    visibilitySettings: {
      profile: "group_members",
      activities: "group_members",
      ratingStats: "group_members",
      chemistry: "group_members",
      groups: "group_members",
    },
    createdAt: new Date(),
  };

  it("renders public, group members only, and private players with username, display name, gender, and rating", () => {
    const html = renderToStaticMarkup(
      <FindPlayerList
        players={toFindPlayerSummaries([publicPlayer, groupMemberPlayer, privatePlayer], "usr_pub", new Set(["usr_grp"]))}
        currentAccountId="usr_pub"
      />
    );

    // Display names
    expect(html).toContain("Alex Champion");
    expect(html).toContain("Casey Club");
    expect(html).toContain("Sam Secret");

    // Usernames
    expect(html).toContain("@pickle_ace");
    expect(html).toContain("@club_regular");
    expect(html).toContain("@stealth_drop");

    // Genders (Alex Champion is public female; Sam Secret is private male and hidden from other viewers)
    expect(html).toContain("Female");
    expect(html).not.toContain("Male");

    // Ratings (formatDupr formats Elo: 1000 -> 3.5, 1050 -> 3.625; private player's rating 1240 / 4.1 is hidden)
    expect(html).toContain("Rating:");
    expect(html).toContain("3.625");
    expect(html).not.toContain("4.1");

    // Visibility badges should not be rendered
    expect(html).not.toContain("Everyone");
    expect(html).not.toContain("Group Members Only");
    expect(html).not.toContain("Private");
    expect(html).not.toContain("Only You");
    expect(html).toContain("You");

    // Links to profiles on tappable cards with chevrons, without separate View Profile button
    expect(html).toContain('href="/players/pickle_ace"');
    expect(html).toContain('href="/players/club_regular"');
    expect(html).toContain('href="/players/stealth_drop"');
    expect(html).not.toContain("View Profile");

    // Search bar and compact filter button
    expect(html).toContain('id="player-search"');
    expect(html).toContain('placeholder="Search name or username"');
    expect(html).toContain('data-testid="find-players-filter-btn"');
    expect(html).not.toContain(">Search<");
  });

  it("sends group-members-only details to people who share a group, and not to others", async () => {
    const repo = new InMemoryRepositories({
      playerAccounts: [publicPlayer, groupMemberPlayer],
      groups: [{ id: "grp_1", name: "Club", createdAt: new Date() }],
    });
    setTestDependencies({ repository: repo });
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_pub");
    const page = async () => JSON.stringify(await FindPlayersPage({ searchParams: Promise.resolve({ q: "club" }) }));

    expect(await page()).not.toContain("1150");
    await repo.addPlayerToGroup("usr_pub", "grp_1");
    await repo.addPlayerToGroup("usr_grp", "grp_1");
    expect(await page()).toContain("1150");
    setTestDependencies(null);
  });

  it("renders empty state when no players match search", () => {
    const html = renderToStaticMarkup(
      <FindPlayerList players={[]} currentAccountId={null} />
    );
    expect(html).toContain("No players match that search.");
  });

  it("renders FindPlayersPage with unboxed header and searches correctly when signed in", async () => {
    const repo = new InMemoryRepositories({
      playerAccounts: [publicPlayer, privatePlayer],
    });
    setTestDependencies({ repository: repo });
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_pub");

    // Test with empty query
    const jsxAll = await FindPlayersPage({ searchParams: Promise.resolve({}) });
    const htmlAll = renderToStaticMarkup(jsxAll);
    expect(htmlAll).toContain("Find Players");
    expect(htmlAll).not.toContain("Pickleball Community");
    // Verify unboxed header (no card box around header)
    expect(htmlAll).not.toContain("rounded-3xl border-2 border-black bg-surface p-5");
    expect(htmlAll).toContain("Alex Champion");
    expect(htmlAll).toContain("Sam Secret");
    // Props handed to the client component carry no credentials, and no hidden rating (#216, #217)
    const clientProps = JSON.stringify(jsxAll);
    expect(clientProps).not.toContain("hash1");
    expect(clientProps).not.toContain("hash2");
    expect(clientProps).not.toContain("passwordHash");
    expect(clientProps).not.toContain("1240");

    // Test with query filtering for "stealth"
    const jsxFiltered = await FindPlayersPage({
      searchParams: Promise.resolve({ q: "stealth" }),
    });
    const htmlFiltered = renderToStaticMarkup(jsxFiltered);
    expect(htmlFiltered).toContain("Sam Secret");
    expect(htmlFiltered).not.toContain("Alex Champion");

    setTestDependencies(null);
  });

  it("redirects FindPlayersPage to /player-login when signed out", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(null);

    await expect(
      FindPlayersPage({ searchParams: Promise.resolve({}) })
    ).rejects.toThrow("REDIRECT:/player-login?next=%2Fplayers%2Ffind");
  });

  it("displays limited information for private player profile when signed in as another user", async () => {
    const repo = new InMemoryRepositories({
      playerAccounts: [publicPlayer, privatePlayer],
    });
    setTestDependencies({ repository: repo });
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr_pub");

    // Viewing private player as another user
    const jsx = await PlayerPublicProfilePage({
      params: Promise.resolve({ username: "stealth_drop" }),
    });
    const html = renderToStaticMarkup(jsx);

    // Visible things
    expect(html).toContain("Sam Secret");
    expect(html).toContain("@stealth_drop");
    expect(html).toContain("Private");
    expect(html).toContain("This Profile is Private");

    // Hidden things (not visible for private profile)
    expect(html).not.toContain("Past Sessions");
    expect(html).not.toContain("Rating over time");
    expect(html).not.toContain("Chemistry Spotlight");
    expect(html).not.toContain("My Groups");
    expect(html).not.toContain("current rating");

    setTestDependencies(null);
  });

  it("redirects PlayerPublicProfilePage to /player-login when signed out", async () => {
    const repo = new InMemoryRepositories({
      playerAccounts: [publicPlayer],
    });
    setTestDependencies({ repository: repo });
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(null);

    await expect(
      PlayerPublicProfilePage({ params: Promise.resolve({ username: "pickle_ace" }) })
    ).rejects.toThrow("REDIRECT:/player-login?next=%2Fplayers%2Fpickle_ace");

    setTestDependencies(null);
  });
});

