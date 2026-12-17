import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { EndSessionNowButton, endSessionWarning } from "@/components/groups/end-session-now-button";

const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: mockRefresh,
  }),
}));

vi.mock("@/app/actions/sessions", () => ({
  endSessionAction: vi.fn(async () => ({ ok: true, data: { id: "ses_1", status: "completed" } })),
}));

vi.mock("@/app/actions/open-play", () => ({
  endOpenPlaySessionAction: vi.fn(async () => ({ ok: true, data: { id: "ses_open", status: "completed" } })),
}));

vi.mock("@/lib/animations/session-signoff", () => ({
  markSessionEnded: vi.fn(),
}));

describe("EndSessionNowButton Component", () => {
  const groupId = "grp_test";
  const sessionId = "ses_test";

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders with red styling, full width, and correct button text", () => {
    const html = renderToStaticMarkup(
      <EndSessionNowButton groupId={groupId} sessionId={sessionId} />
    );

    expect(html).toContain('data-testid="end-session-now-button"');
    expect(html).toContain("End</span>");
    expect(html).toContain("End Session</span>");
    expect(html).not.toContain("End Session Now");
    expect(html).toContain("bg-[#ff6b6b]");
    expect(html).toContain("text-black");
    expect(html).toContain("border-2 border-black");
    expect(html).toContain("shadow-[2px_2px_0px_0px_#000]");
    expect(html).toContain("w-full");
    // Calm button type: bold body font in normal case, not all caps
    expect(html).toContain("font-bold");
    expect(html).not.toContain("uppercase");
  });

  it("renders correctly for open play sessions", () => {
    const html = renderToStaticMarkup(
      <EndSessionNowButton
        groupId={groupId}
        sessionId={sessionId}
        sessionType="open_play"
        sessionVersion={2}
      />
    );

    expect(html).toContain('data-testid="end-session-now-button"');
    expect(html).toContain("End Session");
    expect(html).toContain("bg-[#ff6b6b]");
  });

  it("does not end anything on render; the confirmation names what will be lost", () => {
    const html = renderToStaticMarkup(<EndSessionNowButton groupId={groupId} sessionId={sessionId} gamesInProgress={2} />);
    expect(html).not.toContain("End this session?");
    expect(endSessionWarning("regular", 2)).toBe("2 games are still in progress and won't be recorded. A session can't be reopened after it ends.");
    expect(endSessionWarning("regular", 1)).toContain("1 game is still in progress");
    expect(endSessionWarning("regular", 0)).toBe("A session can't be reopened after it ends.");
    expect(endSessionWarning("open_play", 3)).toContain("won't be able to log more games");
  });

  it("renders a compact inline stop-icon button for active session card headers", () => {
    const html = renderToStaticMarkup(
      <EndSessionNowButton groupId={groupId} sessionId={sessionId} sessionType="open_play" compact />
    );

    expect(html).toContain('data-testid="end-session-now-button"');
    expect(html).toContain('aria-label="End session"');
    expect(html).toContain("<rect");
    expect(html).not.toContain(">End</button>");
    expect(html).toContain("border-2 border-black");
    expect(html).toContain("shadow-[2px_2px_0px_0px_#000]");
    expect(html).toContain("text-red-600");
    expect(html).not.toContain("w-full");
  });
});
