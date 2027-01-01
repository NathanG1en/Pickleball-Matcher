import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ResponsiveNavigation } from "@/components/navigation/responsive-navigation";
import { NavigationBarFallback } from "@/components/navigation/app-navigation-shell";
import { GroupTabs } from "@/components/groups/group-tabs";
import {
  clearRememberedTabPaths,
  getActiveNavTab,
  getRememberedTabPathsSnapshot,
  loadRememberedTabPaths,
  recordActiveTabPath,
  resetTabPath,
  resolveTabHref,
  saveRememberedTabPaths,
  type TabPathMap,
} from "@/lib/navigation/tab-memory";

// Mock next/navigation
let currentPathname = "/";
vi.mock("next/navigation", () => ({
  usePathname: () => currentPathname,
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
}));

describe("ResponsiveNavigation Component", () => {
  const mockAccount = { username: "dinkmaster" };

  it("renders desktop and mobile navigation elements with the 5 core destinations when signed in", () => {
    currentPathname = "/";
    const html = renderToStaticMarkup(<ResponsiveNavigation playerAccount={mockAccount} />);

    // Branding
    expect(html).toContain('class="relly-wordmark text-2xl');
    expect(html).toContain(">relly</span>");
    expect(html).toContain("/mascot-svg/peek.svg");

    // Desktop navigation links
    expect(html).toContain('href="/"');
    expect(html).toContain('href="/players/groups"');
    expect(html).toContain('href="/training"');
    expect(html).toContain('href="/players/find"');
    expect(html).toContain('href="/players"');

    // Labels
    expect(html).toContain("Home");
    expect(html).toContain("Groups");
    expect(html).toContain("Training");
    expect(html).toContain("Players");
    expect(html).toContain("@dinkmaster");

    // Desktop nav should exist and be hidden on mobile
    expect(html).toContain('aria-label="Desktop main navigation"');
    expect(html).toContain('hidden md:flex items-center gap-1.5');

    // Mobile bottom nav should exist
    expect(html).toContain('aria-label="Mobile bottom navigation"');

    // Top header is desktop-only (hidden on mobile to save vertical space)
    expect(html).toContain("hidden md:block sticky top-0");
    expect(html).toContain("hidden md:flex items-center gap-2");

    // Bottom navigation must NOT contain "Log Out"
    const bottomNavStart = html.indexOf('aria-label="Mobile bottom navigation"');
    const bottomNavHtml = html.slice(bottomNavStart);
    expect(bottomNavHtml).not.toContain("Log Out");

    // In desktop navigation, Training appears after Players
    const desktopNavStart = html.indexOf('aria-label="Desktop main navigation"');
    const desktopNavHtml = html.slice(desktopNavStart, html.indexOf("</div>", desktopNavStart));
    const desktopPlayersIdx = desktopNavHtml.indexOf('href="/players/find"');
    const desktopTrainingIdx = desktopNavHtml.indexOf('href="/training"');
    expect(desktopPlayersIdx).toBeLessThan(desktopTrainingIdx);

    // In mobile bottom navigation, Training appears after Players
    const mobilePlayersIdx = bottomNavHtml.indexOf('href="/players/find"');
    const mobileTrainingIdx = bottomNavHtml.indexOf('href="/training"');
    expect(mobilePlayersIdx).toBeLessThan(mobileTrainingIdx);
  });

  it("renders only branding and Sign In button when signed out, hiding navigation destinations and bottom bar", () => {
    currentPathname = "/";
    const html = renderToStaticMarkup(<ResponsiveNavigation playerAccount={null} />);

    // Branding
    expect(html).toContain("Relly");
    expect(html).toContain("/mascot-svg/peek.svg");

    // Sign in link on desktop
    expect(html).toContain('href="/player-login"');
    expect(html).toContain("Sign In");

    // Desktop nav and links to groups/players/profile should NOT exist
    expect(html).not.toContain('aria-label="Desktop main navigation"');
    expect(html).not.toContain('href="/players/groups"');
    expect(html).not.toContain('href="/players/find"');
    expect(html).not.toContain('href="/players"');

    // Mobile bottom nav should NOT exist
    expect(html).not.toContain('aria-label="Mobile bottom navigation"');
  });

  it("highlights Home as active when pathname is '/'", () => {
    currentPathname = "/";
    const html = renderToStaticMarkup(<ResponsiveNavigation playerAccount={mockAccount} />);

    // Active tab in desktop nav has aria-current="page"
    expect(html).toMatch(/aria-current="page"[^>]*href="\/"/);
    // Groups, Players are not active
    expect(html).not.toMatch(/aria-current="page"[^>]*href="\/players\/groups"/);
    expect(html).not.toMatch(/aria-current="page"[^>]*href="\/players\/find"/);
  });

  it("highlights Groups as active when pathname is '/players/groups' or inside a group", () => {
    currentPathname = "/players/groups";
    let html = renderToStaticMarkup(<ResponsiveNavigation playerAccount={mockAccount} />);
    expect(html).toMatch(/aria-current="page"[^>]*href="\/players\/groups"/);

    currentPathname = "/g/grp-123";
    html = renderToStaticMarkup(<ResponsiveNavigation playerAccount={mockAccount} />);
    expect(html).toMatch(/aria-current="page"[^>]*href="\/players\/groups"/);
  });

  it("highlights Training as active when pathname is '/training'", () => {
    currentPathname = "/training";
    const html = renderToStaticMarkup(<ResponsiveNavigation playerAccount={mockAccount} />);
    expect(html).toMatch(/aria-current="page"[^>]*href="\/training"/);
    expect(html).not.toMatch(/aria-current="page"[^>]*href="\/"/);
  });

  it("highlights Players as active when pathname is '/players/find'", () => {
    currentPathname = "/players/find";
    const html = renderToStaticMarkup(<ResponsiveNavigation playerAccount={mockAccount} />);
    expect(html).toMatch(/aria-current="page"[^>]*href="\/players\/find"/);
    expect(html).not.toMatch(/aria-current="page"[^>]*href="\/"/);
  });

  it("highlights Profile as active when pathname is '/players'", () => {
    currentPathname = "/players";
    const html = renderToStaticMarkup(<ResponsiveNavigation playerAccount={mockAccount} />);
    expect(html).toMatch(/aria-current="page"[^>]*href="\/players"/);
    expect(html).not.toMatch(/aria-current="page"[^>]*href="\/"/);
  });

  it("highlights Players (not Profile) when viewing another player's profile", () => {
    currentPathname = "/players/other_player";
    const html = renderToStaticMarkup(<ResponsiveNavigation playerAccount={mockAccount} />);
    expect(html).toMatch(/aria-current="page"[^>]*href="\/players\/find"/);
    expect(html).not.toMatch(/aria-current="page"[^>]*href="\/players"/);
    expect(html).toContain('aria-label="Players" aria-current="page"');
    expect(html).not.toContain('aria-label="Profile" aria-current="page"');
  });

  it("highlights Profile (not Players) when viewing own profile at /players/[username]", () => {
    currentPathname = "/players/dinkmaster";
    const html = renderToStaticMarkup(<ResponsiveNavigation playerAccount={mockAccount} />);
    expect(html).toMatch(/aria-current="page"[^>]*href="\/players"/);
    expect(html).not.toMatch(/aria-current="page"[^>]*href="\/players\/find"/);
    expect(html).toContain('aria-label="Profile" aria-current="page"');
    expect(html).not.toContain('aria-label="Players" aria-current="page"');
  });

  it("displays player account avatar and username when signed in", () => {
    currentPathname = "/";
    const html = renderToStaticMarkup(
      <ResponsiveNavigation playerAccount={{ username: "dinkmaster" }} />,
    );

    expect(html).toContain("@dinkmaster");
    expect(html).toContain("D"); // Avatar initial
    expect(html).toContain('aria-label="Account options menu"');
  });

  it("renders customized avatarColor and avatarIcon in the navbar profile badge", () => {
    currentPathname = "/";
    const html = renderToStaticMarkup(
      <ResponsiveNavigation
        playerAccount={{
          username: "dinkmaster",
          name: "Dink Master",
          avatarColor: "lavender",
          avatarIcon: "paddle",
        }}
      />,
    );

    expect(html).toContain("bg-[#e9d5ff]");
    expect(html).toContain("<svg");
  });

  it("shows mobile bottom navigation with Groups active on session pages (/sessions/)", () => {
    currentPathname = "/g/grp-123/sessions/ses-456";
    const html = renderToStaticMarkup(<ResponsiveNavigation playerAccount={mockAccount} />);

    expect(html).toContain('aria-label="Mobile bottom navigation"');
    expect(html).toContain('aria-label="Groups" aria-current="page"');
    expect(html).toContain('href="/players/groups"');
  });

  it("hides navigation entirely on /player-login to center the card without header scroll", () => {
    currentPathname = "/player-login";
    const html = renderToStaticMarkup(<ResponsiveNavigation playerAccount={null} />);
    expect(html).toBe("");
  });

  it("hides NavigationBarFallback on mobile so Suspense never flashes a mobile header", () => {
    const html = renderToStaticMarkup(<NavigationBarFallback />);
    expect(html).toContain("hidden md:block sticky top-0");
    expect(html).toContain('class="relly-wordmark text-2xl');
    expect(html).toContain('data-relly-pose="peek"');
  });
});

describe("Navigation Tab Subpage Memory", () => {
  it("maps routes to their owning navigation tab", () => {
    expect(getActiveNavTab("/", "dinkmaster")).toBe("home");
    expect(getActiveNavTab("/players/groups", "dinkmaster")).toBe("groups");
    expect(getActiveNavTab("/setup", "dinkmaster")).toBe("groups");
    expect(getActiveNavTab("/g/grp-123/sessions/ses-456", "dinkmaster")).toBe("groups");
    expect(getActiveNavTab("/players/find", "dinkmaster")).toBe("players");
    expect(getActiveNavTab("/players/other_player", "dinkmaster")).toBe("players");
    expect(getActiveNavTab("/guests/tok_abc123", "dinkmaster")).toBe("players");
    expect(getActiveNavTab("/players", "dinkmaster")).toBe("profile");
    expect(getActiveNavTab("/players/dinkmaster", "dinkmaster")).toBe("profile");
    expect(getActiveNavTab("/training", "dinkmaster")).toBe("training");
    expect(getActiveNavTab("/training/drills/123", "dinkmaster")).toBe("training");
    expect(getActiveNavTab("/temporary", "dinkmaster")).toBeNull();
  });

  it("remembers each tab's subpage when switching tabs and resets to root when clicking the active tab", () => {
    let paths: TabPathMap = {};

    // User is in a group session
    paths = recordActiveTabPath(paths, "groups", "/g/grp-123/sessions/ses-456");
    // User switches to another player's profile
    paths = recordActiveTabPath(paths, "players", "/players/alice");
    // User switches to Training
    paths = recordActiveTabPath(paths, "training", "/training/plan/new");
    // User switches to Profile
    paths = recordActiveTabPath(paths, "profile", "/players");

    // While on Profile, Groups, Players, and Training point to their remembered subpages
    expect(resolveTabHref("groups", "profile", paths)).toBe("/g/grp-123/sessions/ses-456");
    expect(resolveTabHref("players", "profile", paths)).toBe("/players/alice");
    expect(resolveTabHref("training", "profile", paths)).toBe("/training/plan/new");

    // Switching back to Groups lands on the session; clicking Groups again resets to /players/groups
    expect(resolveTabHref("groups", "groups", paths)).toBe("/players/groups");
    paths = resetTabPath(paths, "groups");
    expect(resolveTabHref("groups", "profile", paths)).toBe("/players/groups");
  });

  it("preserves query parameters and ignores unsafe or non-relative paths", () => {
    let paths: TabPathMap = {};
    paths = recordActiveTabPath(paths, "players", "/players/find?q=alice");
    expect(resolveTabHref("players", "profile", paths)).toBe("/players/find?q=alice");

    paths = recordActiveTabPath(paths, "groups", "/g/grp-123?tab=activity");
    expect(resolveTabHref("groups", "profile", paths)).toBe("/g/grp-123?tab=activity");

    // Unsafe protocol-relative or external URLs are ignored
    paths = recordActiveTabPath(paths, "groups", "//evil.example.com");
    expect(resolveTabHref("groups", "profile", paths)).toBe("/g/grp-123?tab=activity");
  });

  it("renders GroupTabs with the restored subtab active", () => {
    const html = renderToStaticMarkup(
      <GroupTabs
        playerCount={8}
        defaultTab="activity"
        rosterContent={<div>Roster Content</div>}
        leaderboardContent={<div>Leaderboard Content</div>}
        activityContent={<div>Activity Content</div>}
      />,
    );

    expect(html).toContain('id="tab-activity" aria-selected="true"');
    expect(html).toContain('id="tab-roster" aria-selected="false"');
    expect(html).toContain('id="panel-activity" role="tabpanel" aria-labelledby="tab-activity" class="block');
  });

  it("keeps remembered tab paths in memory for the current launch and starts empty on boot", () => {
    expect(getRememberedTabPathsSnapshot()).toBe("{}");
    saveRememberedTabPaths({ groups: "/g/grp-123" });
    expect(loadRememberedTabPaths()).toEqual({ groups: "/g/grp-123" });
    clearRememberedTabPaths();
    expect(loadRememberedTabPaths()).toEqual({});
  });
});

