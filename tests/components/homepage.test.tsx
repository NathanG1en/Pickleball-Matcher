import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import HomePage from "@/app/(home)/page";
import * as actionContext from "@/app/actions/action-context";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { saveRecentGroup } from "@/lib/storage/recent-groups";
import { setTestDependencies } from "@/lib/server/dependencies";
import { renderStreamed } from "@/test-support/render-streamed";

// Mock router
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  const getActivePlayerAccountId = vi.fn<typeof actual.getActivePlayerAccountId>();
  return {
    ...actual,
    getActivePlayerAccountId,
    // The home page reads the account in one step; answer it from the same faked sign-in.
    getActivePlayerAccount: vi.fn(async () => {
      const accountId = await getActivePlayerAccountId();
      return accountId ? actual.getActionRepository().getPlayerAccount(accountId) : null;
    }),
  };
});

const mockGuestGroups = vi.fn<() => Promise<Record<string, string>>>();
vi.mock("@/lib/auth/guest-session", () => ({
  getGuestGroupPlayerIds: () => mockGuestGroups(),
}));

const mockStorage: Record<string, string> = {};
const storageMock: Storage = {
  getItem: (key: string) => mockStorage[key] || null,
  setItem: (key: string, val: string) => {
    mockStorage[key] = val;
  },
  removeItem: (key: string) => {
    delete mockStorage[key];
  },
  clear: () => {
    for (const key of Object.keys(mockStorage)) {
      delete mockStorage[key];
    }
  },
  key: (index: number) => Object.keys(mockStorage)[index] || null,
  get length() {
    return Object.keys(mockStorage).length;
  },
};

describe("HomePage authentication states", () => {
  beforeEach(() => {
    storageMock.clear();
    Object.defineProperty(globalThis, "window", {
      value: {
        addEventListener: () => { },
        removeEventListener: () => { },
        dispatchEvent: () => true,
        localStorage: storageMock,
      },
      writable: true,
      configurable: true,
    });
    Object.defineProperty(globalThis, "localStorage", {
      value: storageMock,
      writable: true,
      configurable: true,
    });
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(null);
    mockGuestGroups.mockResolvedValue({});
  });

  afterEach(() => {
    setTestDependencies(null);
    vi.clearAllMocks();
  });

  it("renders logged-out home page without device groups or quick session option, with sign in", async () => {
    saveRecentGroup({ id: "grp-1", name: "Sunset Pickleballers" });

    const html = await renderStreamed(HomePage());

    // Groups saved on device or action cards should NOT be visible when logged out
    expect(html).not.toContain("Sunset Pickleballers");
    expect(html).not.toContain("Your Group on this Device");
    expect(html).not.toContain("Your groups");
    expect(html).not.toContain("Find Groups");
    expect(html).not.toContain("Find Players");
    expect(html).not.toContain("Create A Group");

    // Sign in options should be visible, quick session removed
    expect(html).toContain("Sign In to Play");
    expect(html).toContain("Create an Account");
    expect(html).not.toContain("Start a Quick Session");
    expect(html).not.toContain("/temporary");
    expect(html).not.toContain("Legacy organizer PIN sign in");

    // Clickable Relly mascot hero replaces the old tagline/feature slogans
    expect(html).toContain('data-relly-pose="wave"');
    expect(html).toContain("cursor-pointer");
    expect(html).toContain('class="relly-wordmark');
    expect(html).toContain(">relly<");
    expect(html).not.toContain("FAIR ROUNDS");
    expect(html).not.toContain("Equal Sits");
    expect(html).not.toContain("New Pairs");
    expect(html).not.toContain("Fair Games");
    expect(html).not.toContain("Even court time");
    // Yellow Pickleball Matchmaker eyebrow badge should be removed (branding belongs in top navigation header)
    expect(html).not.toContain("Pickleball Matchmaker");

    // Log out button should NOT be visible
    expect(html).not.toContain("Log Out");

    // Signed-out main container fills the screen with centered hero and desktop 2-column split
    expect(html).toContain("Fair rounds. Fresh partners.");
    expect(html).toContain("min-h-[100svh]");
    expect(html).toContain("lg:grid-cols-2");
  });

  it("renders logged-in home page with the account's groups above actions, and hides temporary group option and log out button", async () => {
    saveRecentGroup({ id: "grp-1", name: "Sunset Pickleballers" });
    const repo = new InMemoryRepositories({
      groups: [
        {
          id: "grp-1",
          name: "Sunset Pickleballers",
          createdAt: new Date(),
          ownerAccountId: "usr-1",
        },
      ],
      playerAccounts: [
        {
          id: "usr-1",
          username: "player1",
          name: "Player One",
          passwordHash: "hash",
          skillLevel: "intermediate",
          initialRating: 1000,
          createdAt: new Date(),
        },
      ],
    });
    setTestDependencies({ repository: repo });
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr-1");

    const html = await renderStreamed(HomePage());

    // The account's groups come from the server, not this device's history
    expect(html).toContain("Sunset Pickleballers");
    expect(html).toContain("Your groups");
    expect(html).toContain('href="/g/grp-1"');
    expect(html).not.toContain("LIVE NOW");

    // Action buttons when logged in
    expect(html).toContain("Create A Group");
    expect(html).toContain("Find Groups");
    expect(html).toContain("Find Players");
    expect(html).toContain("View Profile");
    expect(html).toContain("Playing as");
    expect(html).toContain("@player1");
    expect(html).not.toContain("Log Out");

    // Signed-in hero shows a personalized encouraging prompt and waving Relly for non-milestone prompts
    expect(html).toContain('data-testid="home-hero-prompt"');
    expect(html).toContain('data-relly-pose="wave"');
    expect(html).not.toContain('data-relly-pose="hyped"');
    expect(html).not.toContain("Fair rounds. Fresh partners.");

    // Standalone greeting between hero and your groups is removed
    expect(html).not.toContain("WELCOME BACK, Player One");

    // Order: View Profile (in hero footer) -> Your groups -> Find Groups/Players -> Create A Group
    const viewProfileIdx = html.indexOf("View Profile");
    const yourGroupsIdx = html.indexOf("Your groups");
    const findGroupsIdx = html.indexOf("Find Groups");
    const findPlayersIdx = html.indexOf("Find Players");
    const createGroupIdx = html.indexOf("Create A Group");

    expect(viewProfileIdx).toBeLessThan(yourGroupsIdx);
    expect(yourGroupsIdx).toBeLessThan(findGroupsIdx);
    expect(findGroupsIdx).toBeLessThan(createGroupIdx);
    expect(findPlayersIdx).toBeLessThan(createGroupIdx);

    // Font weight: Find Groups and Find Players share the same font-bold weight
    expect(html).toMatch(/class="[^"]*font-bold[^"]*"[^>]*href="\/players\/groups"/);
    expect(html).toMatch(/class="[^"]*font-bold[^"]*"[^>]*href="\/players\/find"/);

    // Main action cards: icon badges have no drop shadow, top-right chevrons replace bottom footer links, and Create A Group is not blue
    const mainActionsMatch = html.match(/aria-label="Main actions"[\s\S]*?<\/section>/);
    expect(mainActionsMatch).not.toBeNull();
    const mainActionsHtml = mainActionsMatch![0];
    expect(mainActionsHtml).not.toContain("shadow-[2px_2px_0px_0px_#000]");
    expect(mainActionsHtml).not.toContain("→");
    expect(mainActionsHtml).not.toContain("Browse groups");
    expect(mainActionsHtml).not.toContain("Search roster");
    expect(mainActionsHtml).not.toContain("Start group setup");
    expect(mainActionsHtml).not.toContain("bg-sky-100");
    expect(mainActionsHtml).toContain("bg-sky");
    expect(mainActionsHtml).toContain("Search players by name or @username.");
    expect((mainActionsHtml.match(/d="m9 18 6-6-6-6"/g) ?? []).length).toBe(3);


    // Sign In button, Make Temporary Group, legacy PIN link, and yellow matchmaker eyebrow badge should be GONE
    expect(html).not.toContain("Sign In to Play");
    expect(html).not.toContain("Start a Quick Session");
    expect(html).not.toContain("Legacy organizer PIN sign in");
    expect(html).not.toContain("Pickleball Matchmaker");
  });

  it("does not render recent groups the player is not part of even if looked at and saved on device", async () => {
    saveRecentGroup({ id: "grp-other", name: "Other Pickleballers" });
    const repo = new InMemoryRepositories({
      groups: [
        {
          id: "grp-other",
          name: "Other Pickleballers",
          createdAt: new Date(),
          ownerAccountId: "someone-else",
          isPublic: true,
        },
      ],
      playerAccounts: [
        {
          id: "usr-1",
          username: "player1",
          name: "Player One",
          passwordHash: "hash",
          skillLevel: "intermediate",
          initialRating: 1000,
          createdAt: new Date(),
        },
      ],
    });
    setTestDependencies({ repository: repo });
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr-1");

    const html = await renderStreamed(HomePage());

    expect(html).not.toContain("Other Pickleballers");
    expect(html).not.toContain("Your groups");
  });

  it("puts live sessions first in a single compact grouped banner with one-tap links to each court", async () => {
    const repo = new InMemoryRepositories({
      groups: [
        { id: "grp-1", name: "Sunset Pickleballers", createdAt: new Date(), ownerAccountId: "usr-1" },
        { id: "grp-2", name: "Morning Dink Club", createdAt: new Date(), ownerAccountId: "usr-1" },
      ],
      playerAccounts: [
        { id: "usr-1", username: "player1", name: "Player One", passwordHash: "hash", skillLevel: "intermediate", initialRating: 1000, createdAt: new Date() },
      ],
      sessions: [
        { id: "ses-1", groupId: "grp-1", courtCount: 2, status: "active", currentRoundNumber: 3, startedAt: new Date(), endedAt: null, version: 4 },
        { id: "ses-2", groupId: "grp-2", courtCount: 1, status: "active", type: "open_play", currentRoundNumber: 0, startedAt: new Date(), endedAt: null, version: 1 },
      ],
    });
    setTestDependencies({ repository: repo });
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr-1");

    const html = await renderStreamed(HomePage());

    expect(html).toContain("LIVE NOW (2)");
    expect(html).toContain("Round 3 in play");
    expect(html).toContain("Open play running");
    expect(html).toContain('href="/g/grp-1/sessions/ses-1"');
    expect(html).toContain('href="/g/grp-2/sessions/ses-2"');
    expect(html).toContain(">Court<");
    expect(html).not.toContain("See my court");
    expect(html).not.toContain("Live now ·");
    expect(html.indexOf("LIVE NOW (2)")).toBeLessThan(html.indexOf('id="home-title"'));
    // Both rows live inside one grouped banner above the hero, without container drop shadows.
    expect((html.match(/data-testid="home-live-session"/g) ?? []).length).toBe(2);
    expect((html.match(/LIVE NOW \(/g) ?? []).length).toBe(1);
    expect(html).not.toMatch(/aria-label="Live now \(2\)"[^>]*shadow-\[/);
    expect(html).not.toMatch(/aria-labelledby="home-title"[^>]*shadow-\[/);
    expect(html).not.toMatch(/shadow-\[[^"]*"[^>]*aria-labelledby="home-title"/);
    expect(html).not.toMatch(/aria-labelledby="your-groups-heading"[^>]*shadow-\[/);
    // The live banner is the way into the session; the group row just opens the group.
    expect(html).not.toContain("Live →");
    expect(html).toContain('href="/g/grp-1"');
  });

  it("hides inactive open play sessions on the home page without writing during GET (#231, #331)", async () => {
    const staleStartedAt = new Date(Date.now() - 5 * 60 * 60 * 1000);
    const repo = new InMemoryRepositories({
      groups: [
        { id: "grp-1", name: "Morning Dink Club", createdAt: staleStartedAt, ownerAccountId: "usr-1" },
      ],
      playerAccounts: [
        { id: "usr-1", username: "player1", name: "Player One", passwordHash: "hash", skillLevel: "intermediate", initialRating: 1000, createdAt: staleStartedAt },
      ],
      sessions: [
        { id: "ses-stale", groupId: "grp-1", courtCount: 1, status: "active", type: "open_play", currentRoundNumber: 0, startedAt: staleStartedAt, endedAt: null, version: 1 },
      ],
    });
    setTestDependencies({ repository: repo });
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr-1");

    const html = await renderStreamed(HomePage());

    expect(html).not.toContain("LIVE NOW");
    expect(html).not.toContain("Open play running");
    expect((await repo.getSession("ses-stale"))?.status).toBe("active");
  });

  it("does not show groups to signed-out visitors even if guest groups exist", async () => {
    const repo = new InMemoryRepositories({
      groups: [
        { id: "grp-1", name: "Sunset Pickleballers", createdAt: new Date(), ownerAccountId: "usr-1" },
        { id: "grp-2", name: "Left Behind", createdAt: new Date(), ownerAccountId: "usr-1" },
      ],
      players: [
        { id: "ply-guest", groupId: "grp-1", name: "Alice", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: true, accountId: null },
        { id: "ply-gone", groupId: "grp-2", name: "Alice", initialRating: 1000, rating: 1000, ratedGamesPlayed: 0, active: false, accountId: null },
      ],
    });
    setTestDependencies({ repository: repo });
    mockGuestGroups.mockResolvedValue({ "grp-1": "ply-guest", "grp-2": "ply-gone" });

    const html = await renderStreamed(HomePage());

    // Signed-out visitors see only welcome and sign-in options
    expect(html).not.toContain("Your groups");
    expect(html).not.toContain("Sunset Pickleballers");
    expect(html).not.toContain("Left Behind");
    expect(html).toContain("Sign In to Play");
    expect(html).toContain("Create an Account");
  });

  it("shows a milestone prompt on the signed-in hero card when approaching a game milestone", async () => {
    const repo = new InMemoryRepositories({
      groups: [
        { id: "grp-1", name: "Sunset Pickleballers", createdAt: new Date(), ownerAccountId: "usr-1" },
      ],
      playerAccounts: [
        { id: "usr-1", username: "player1", name: "Player One", passwordHash: "hash", skillLevel: "intermediate", initialRating: 1000, createdAt: new Date() },
      ],
    });
    vi.spyOn(repo, "listPlayerSessionHistory").mockResolvedValue([
      {
        sessionId: "ses-1",
        groupId: "grp-1",
        groupName: "Sunset Pickleballers",
        startedAt: new Date(),
        wins: 28,
        losses: 21,
        rating: 1050,
      },
    ]);
    vi.spyOn(repo, "listPlayerRecapMatches").mockResolvedValue([]);
    setTestDependencies({ repository: repo });
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr-1");

    const html = await renderStreamed(HomePage());

    expect(html).toContain('data-testid="home-hero-prompt"');
    expect(html).toContain('data-relly-pose="hyped"');
    expect(html).toContain("Milestone:");
    expect(html).toContain("1 match away from your 50th game!");
  });
});

