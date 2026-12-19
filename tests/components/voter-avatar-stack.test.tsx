import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { VoterAvatarStack, VoterListSheet } from "@/components/polls/voter-avatar-stack";
import type { CourtPollVoter } from "@/lib/polls/types";

function makeVoters(count: number): CourtPollVoter[] {
  return Array.from({ length: count }, (_, idx) => ({
    accountId: `acc-${idx + 1}`,
    name: `Player ${idx + 1}`,
    avatarColor: idx % 2 === 0 ? "yellow" : "sky",
    avatarIcon: idx === 0 ? "paddle" : null,
  }));
}

describe("VoterAvatarStack", () => {
  it("renders nothing when there are no voters", () => {
    const html = renderToStaticMarkup(
      <VoterAvatarStack voters={[]} onOpen={() => {}} testId="voters" />,
    );
    expect(html).toBe("");
  });

  it("stacks up to 3 compact 22px avatars without a remainder pill when 3 or fewer voters exist", () => {
    const html = renderToStaticMarkup(
      <VoterAvatarStack voters={makeVoters(3)} onOpen={() => {}} testId="voters" />,
    );

    expect(html).toContain('data-testid="voters"');
    expect(html).toContain("h-[22px] w-[22px]");
    expect(html).toContain("-ml-[6px]");
    expect(html).not.toContain('data-testid="voters-remainder"');
    expect(html).toContain('title="Player 1"');
    expect(html).toContain('title="Player 2"');
    expect(html).toContain('title="Player 3"');
  });

  it("shows the first 3 avatars plus a black +N remainder pill when more than 3 voters exist", () => {
    const html = renderToStaticMarkup(
      <VoterAvatarStack voters={makeVoters(5)} onOpen={() => {}} testId="voters" />,
    );

    expect(html).toContain('title="Player 1"');
    expect(html).toContain('title="Player 2"');
    expect(html).toContain('title="Player 3"');
    expect(html).not.toContain('title="Player 4"');
    expect(html).toContain('data-testid="voters-remainder"');
    expect(html).toContain("bg-black");
    expect(html).toContain("+2");
  });

  it("caps at 2 visible avatars on narrow screens and updates the +N remainder accordingly", () => {
    const html = renderToStaticMarkup(
      <VoterAvatarStack
        voters={makeVoters(5)}
        onOpen={() => {}}
        testId="voters"
        maxVisibleOverride={2}
      />,
    );

    expect(html).toContain('title="Player 1"');
    expect(html).toContain('title="Player 2"');
    expect(html).not.toContain('title="Player 3"');
    expect(html).toContain("+3");
  });
});

describe("VoterListSheet", () => {
  it("renders the court header, scrollable voter cards, YOU badge, and status labels", () => {
    const html = renderToStaticMarkup(
      <VoterListSheet
        isOpen
        onClose={() => {}}
        title="Riverfront Park"
        subtitle="4 players voted"
        statusLabel="Voted"
        voters={makeVoters(4)}
        currentAccountId="acc-2"
      />,
    );

    expect(html).toContain("Riverfront Park");
    expect(html).toContain("4 players voted");
    expect(html).toContain('data-testid="voter-list-sheet-scroll"');
    expect(html).toContain("overflow-y-auto");
    expect(html).toContain("You (Player 2)");
    expect(html).toContain(">YOU<");
    expect(html).toContain(">Voted<");
    expect(html).toContain(">Player 1<");
    expect(html).toContain(">Player 3<");
    expect(html).toContain(">Player 4<");
    // Current user is sorted first
    expect(html.indexOf("You (Player 2)")).toBeLessThan(html.indexOf(">Player 1<"));
  });
});
