import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import PublicGroupsPage from "@/app/players/groups/page";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import * as actionContext from "@/app/actions/action-context";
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
}));

vi.mock("@/app/actions/action-context", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/actions/action-context")>();
  return {
    ...actual,
    getActivePlayerAccountId: vi.fn(),
  };
});

describe("PublicGroupsPage", () => {
  it("redirects to /player-login when signed out", async () => {
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue(null);

    await expect(
      PublicGroupsPage({ searchParams: Promise.resolve({}) })
    ).rejects.toThrow("REDIRECT:/player-login?next=%2Fplayers%2Fgroups");
  });

  it("renders public groups directory when signed in", async () => {
    const repo = new InMemoryRepositories({
      groups: [
        {
          id: "grp-1",
          name: "Metro Pickleball Club",
          createdAt: new Date(),
          isPublic: true,
        },
      ],
    });
    setTestDependencies({ repository: repo });
    vi.mocked(actionContext.getActivePlayerAccountId).mockResolvedValue("usr-1");

    const jsx = await PublicGroupsPage({ searchParams: Promise.resolve({}) });
    const html = renderToStaticMarkup(jsx);

    expect(html).toContain("Find a group");
    expect(html).toContain("Metro Pickleball Club");
    expect(html).toContain('href="/setup"');
    expect(html).toContain("Create Group");
    // Contextual scroll header stays unmounted until scrolled past on mobile
    expect(html).not.toContain('data-testid="mobile-scroll-header"');
    // Verify unboxed header (no card wrapper around header)
    expect(html).not.toContain("rounded-3xl border-2 border-black bg-surface p-4 sm:p-6");
    // Verify live search input and no separate Search button
    expect(html).toContain('id="group-search"');
    expect(html).not.toContain(">Search<");
    expect(html).not.toContain("Want to run your own sessions?");

    setTestDependencies(null);
  });
});

