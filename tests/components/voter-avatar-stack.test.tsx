import React from "react";
import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { VoterAvatarStack } from "@/components/polls/voter-avatar-stack";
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
    const html = renderToStaticMarkup(<VoterAvatarStack voters={[]} testId="voters" />);
    expect(html).toBe("");
  });

  it("stacks up to 3 avatars without a remainder badge when 3 or fewer voters exist", () => {
    const html = renderToStaticMarkup(<VoterAvatarStack voters={makeVoters(3)} testId="voters" />);

    expect(html).toContain('data-testid="voters"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('data-testid="voters-remainder"');
    expect(html).not.toContain('data-testid="voters-list"');
    expect(html).toContain('title="Player 1"');
    expect(html).toContain('title="Player 2"');
    expect(html).toContain('title="Player 3"');
  });

  it("shows the first 3 stacked avatars plus a +X remainder badge when more than 3 voters exist", () => {
    const html = renderToStaticMarkup(<VoterAvatarStack voters={makeVoters(6)} testId="voters" />);

    expect(html).toContain('title="Player 1"');
    expect(html).toContain('title="Player 2"');
    expect(html).toContain('title="Player 3"');
    expect(html).not.toContain('title="Player 4"');
    expect(html).toContain('data-testid="voters-remainder"');
    expect(html).toContain("+3");
    expect(html).not.toContain('data-testid="voters-list"');
  });

  it("renders a scrollable list of all voter display names when expanded", () => {
    const html = renderToStaticMarkup(
      <VoterAvatarStack voters={makeVoters(6)} testId="voters" defaultExpanded />,
    );

    expect(html).toContain('aria-expanded="true"');
    expect(html).toContain('data-testid="voters-list"');
    expect(html).toContain("overflow-y-auto");
    for (let i = 1; i <= 6; i++) {
      expect(html).toContain(`>Player ${i}<`);
    }
  });
});
