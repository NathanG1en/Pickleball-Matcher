import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
}));

import {
  MobileScrollHeader,
  MobileScrollStatusPill,
} from "@/components/ui/mobile-scroll-header";
import {
  StartOpenPlayButton,
  StartSessionModal,
} from "@/components/groups/start-session-modal";
import { SessionScrollHeader } from "@/components/sessions/session-scroll-header";
import {
  formatOpenPlayScrollHeader,
  formatPollScrollStatus,
  formatRegularSessionScrollHeader,
  isElementScrolledPastTop,
  shouldShowScrollHeader,
} from "@/lib/ui/mobile-scroll-header";

describe("mobile scroll header helpers", () => {
  it("shows only once the observed header scrolls above the viewport top", () => {
    expect(shouldShowScrollHeader(40, true)).toBe(false);
    expect(shouldShowScrollHeader(0, true)).toBe(false);
    expect(shouldShowScrollHeader(320, false)).toBe(false);
    expect(shouldShowScrollHeader(0, false)).toBe(true);
    expect(shouldShowScrollHeader(-120, false)).toBe(true);

    expect(isElementScrolledPastTop({ top: 16, bottom: 60, height: 44 })).toBe(false);
    expect(isElementScrolledPastTop({ top: -20, bottom: 24, height: 44 })).toBe(false);
    expect(isElementScrolledPastTop({ top: -44, bottom: 0, height: 44 })).toBe(true);
    expect(isElementScrolledPastTop({ top: -60, bottom: -16, height: 44 })).toBe(true);
    expect(isElementScrolledPastTop({ top: 0, bottom: 0, height: 0 })).toBe(false);
  });

  it("formats regular session scroll header titles and statuses", () => {
    expect(
      formatRegularSessionScrollHeader({
        isCompleted: false,
        currentRoundNumber: 3,
        sessionName: "Tuesday Night",
        groupName: "Eastside",
        presentCount: 12,
      }),
    ).toEqual({
      title: "Round 3",
      statusLabel: "12 playing",
      isLive: true,
    });

    expect(
      formatRegularSessionScrollHeader({
        isCompleted: false,
        currentRoundNumber: null,
        sessionName: null,
        groupName: "Eastside",
        presentCount: 0,
      }),
    ).toEqual({
      title: "Eastside",
      statusLabel: "Live",
      isLive: true,
    });

    expect(
      formatRegularSessionScrollHeader({
        isCompleted: true,
        currentRoundNumber: 5,
        sessionName: "Sunday Ladder",
        groupName: "Eastside",
        presentCount: 8,
      }),
    ).toEqual({
      title: "Sunday Ladder",
      statusLabel: "Completed",
      isLive: false,
    });
  });

  it("formats open play scroll header titles and game counts", () => {
    expect(
      formatOpenPlayScrollHeader({
        isSessionActive: true,
        sessionName: null,
        gameCount: 0,
      }),
    ).toEqual({
      title: "Open Play",
      statusLabel: "0 games",
      isLive: true,
    });

    expect(
      formatOpenPlayScrollHeader({
        isSessionActive: true,
        sessionName: null,
        gameCount: 1,
      }),
    ).toEqual({
      title: "Open Play",
      statusLabel: "1 game",
      isLive: true,
    });

    expect(
      formatOpenPlayScrollHeader({
        isSessionActive: true,
        sessionName: "Morning Drop-in",
        gameCount: 6,
      }),
    ).toEqual({
      title: "Morning Drop-in",
      statusLabel: "6 games",
      isLive: true,
    });

    expect(
      formatOpenPlayScrollHeader({
        isSessionActive: false,
        sessionName: null,
        gameCount: 0,
      }),
    ).toEqual({
      title: "Open Play",
      statusLabel: "Ended",
      isLive: false,
    });
  });

  it("formats poll status pills", () => {
    expect(formatPollScrollStatus({ status: "confirmed", isVotingOpen: false })).toEqual({
      label: "Confirmed",
      tone: "confirmed",
    });
    expect(formatPollScrollStatus({ status: "published", isVotingOpen: true })).toEqual({
      label: "Open",
      tone: "live",
    });
    expect(formatPollScrollStatus({ status: "published", isVotingOpen: false })).toEqual({
      label: "Closed",
      tone: "neutral",
    });
  });
});

describe("MobileScrollHeader", () => {
  it("omits the fixed bar from the DOM until scrolled past so inline text is never duplicated", () => {
    const html = renderToStaticMarkup(
      <MobileScrollHeader
        backHref="/players/groups"
        backLabel="Back to groups"
        title="Parkside Pickleball"
        subtitle="@alex"
      >
        <header>
          <h1>Parkside Pickleball</h1>
          <span>@alex</span>
        </header>
      </MobileScrollHeader>,
    );

    expect(html).toContain("<h1>Parkside Pickleball</h1>");
    expect(html).not.toContain('data-testid="mobile-scroll-header"');
    expect(html.match(/@alex/g)).toHaveLength(1);
  });

  it("renders the mobile-only contextual bar with safe-area styling when visible", () => {
    const html = renderToStaticMarkup(
      <MobileScrollHeader
        defaultVisible
        backHref="/players/groups"
        backLabel="Back to groups"
        title="Parkside Pickleball"
        rightSlot={<MobileScrollStatusPill label="Live" tone="live" />}
      >
        <header>
          <h1>Parkside Pickleball</h1>
        </header>
      </MobileScrollHeader>,
    );

    expect(html).toContain("<h1>Parkside Pickleball</h1>");
    expect(html).toContain('data-testid="mobile-scroll-header"');
    expect(html).toContain('data-visible="true"');
    expect(html).toContain("md:hidden");
    expect(html).toContain("bg-surface");
    expect(html).toContain("border-b-2 border-ink");
    expect(html).toContain("env(safe-area-inset-top, 0px)");
    expect(html).toContain('href="/players/groups"');
    expect(html).toContain('aria-label="Back to groups"');
    expect(html).toContain('aria-label="Scroll to top"');
    expect(html).toContain("Live");
    expect(html).toContain("bg-emerald");
  });

  it("renders left-aligned brand lockup and search jump button when configured", () => {
    const html = renderToStaticMarkup(
      <MobileScrollHeader
        defaultVisible
        align="left"
        leading={<span data-testid="lead-icon">R</span>}
        title="Relly"
        subtitle="@alex"
        focusTargetId="group-search"
        focusButtonLabel="Jump to group search"
      />,
    );

    expect(html).toContain('data-testid="lead-icon"');
    expect(html).toContain("Relly");
    expect(html).toContain("@alex");
    expect(html).toContain('aria-label="Jump to group search"');
  });

  it("renders clickable status pill links and callback back buttons", () => {
    const html = renderToStaticMarkup(
      <MobileScrollHeader
        defaultVisible
        onBack={() => {}}
        backLabel="Change format"
        title="Start Matchmaking"
        rightSlot={
          <MobileScrollStatusPill
            label="3.85"
            tone="accent"
            href="/g/g1/sessions/s1"
          />
        }
      />,
    );

    expect(html).toContain('aria-label="Change format"');
    expect(html).toContain('href="/g/g1/sessions/s1"');
    expect(html).toContain("bg-accent");
    expect(html).toContain("3.85");

    const liveSoftHtml = renderToStaticMarkup(
      <MobileScrollStatusPill label="Live" tone="live-soft" href="/g/g1/sessions/s1" />,
    );
    expect(liveSoftHtml).toContain("bg-accent-soft");
    expect(liveSoftHtml).toContain("bg-emerald");
    expect(liveSoftHtml).toContain('href="/g/g1/sessions/s1"');
  });

  it("renders green plus session triggers for organizer and open-play-only group headers", () => {
    const organizerHtml = renderToStaticMarkup(
      <MobileScrollHeader
        defaultVisible
        backHref="/players/groups"
        title="Parkside"
        rightSlot={<StartSessionModal groupId="g1" variant="header-plus" />}
      />,
    );
    expect(organizerHtml).toContain('data-testid="header-start-session-button"');
    expect(organizerHtml).toContain('aria-label="Start new session"');
    expect(organizerHtml).toContain("bg-accent");
    expect(organizerHtml).not.toContain('data-testid="start-new-session-button"');

    const memberHtml = renderToStaticMarkup(
      <MobileScrollHeader
        defaultVisible
        backHref="/players/groups"
        title="Parkside"
        rightSlot={<StartOpenPlayButton groupId="g1" variant="header-plus" />}
      />,
    );
    expect(memberHtml).toContain('data-testid="header-start-open-play-button"');
    expect(memberHtml).toContain('aria-label="Start open play"');
    expect(memberHtml).toContain("bg-accent");
    expect(memberHtml).not.toContain('data-testid="start-open-play-member-button"');
  });

  it("renders a custom Leave action in SessionScrollHeader for checked-in Open Play players", () => {
    const html = renderToStaticMarkup(
      <SessionScrollHeader
        defaultVisible
        groupId="g1"
        title="Open Play"
        statusLabel="2 games"
        isLive={true}
        rightSlot={
          <button type="button" data-testid="header-leave-open-play-button">
            Leave
          </button>
        }
      >
        <div>Top bar</div>
      </SessionScrollHeader>,
    );

    expect(html).toContain('href="/g/g1"');
    expect(html).toContain('data-testid="header-leave-open-play-button"');
    expect(html).toContain(">Leave<");
    expect(html).not.toContain("2 games");
  });
});
