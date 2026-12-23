import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { ActiveSessionCard } from "@/components/groups/active-session-card";
import type { GameFields, SessionRecord } from "@/lib/domain/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const at = (minute: number) => new Date(Date.UTC(2026, 9, 10, 14, minute));
const session: SessionRecord = {
  id: "ses_live", groupId: "grp_1", courtCount: 2, status: "active", currentRoundNumber: 3,
  startedAt: at(0), endedAt: null, version: 2, type: "regular", name: null,
};
const game = (id: string, courtNumber: number, status: GameFields["status"], t1: number | null = null, t2: number | null = null): GameFields => ({
  id, courtNumber, status, team1Score: t1, team2Score: t2, completedAt: status === "completed" ? at(30) : null, version: 1,
});
const matchPlayers = [
  { matchId: "m1", playerId: "p1", team: 1 as const }, { matchId: "m1", playerId: "p2", team: 1 as const },
  { matchId: "m1", playerId: "p3", team: 2 as const }, { matchId: "m1", playerId: "p4", team: 2 as const },
  { matchId: "m2", playerId: "p5", team: 1 as const }, { matchId: "m2", playerId: "p6", team: 2 as const },
];
const playerNames = { p1: "Alice", p2: "Bob", p3: "Cy", p4: "Di", p5: "Eve" };

function render(props: Partial<React.ComponentProps<typeof ActiveSessionCard>>) {
  return renderToStaticMarkup(
    <ActiveSessionCard
      groupId="grp_1"
      session={session}
      matches={[game("m1", 1, "pending"), game("m2", 2, "completed", 11, 6)]}
      matchPlayers={matchPlayers}
      playerNames={playerNames}
      viewerPlayerId="p5"
      isOrganizer={false}
      {...props}
    />,
  );
}

describe("ActiveSessionCard (#291)", () => {
  it("shows a round-based session's matchups with the viewer's court first", () => {
    const html = render({});
    expect(html).toContain('aria-label="View Live Session"');
    expect(html).toContain("Live Session");
    expect(html).toContain("· R3");
    expect(html.indexOf("Court 2:")).toBeLessThan(html.indexOf("Court 1:"));
    expect(html).toContain("You&#x27;re here");
    // A missing name falls back to the player id.
    expect(html).toContain("p6");
    expect(html).toContain("11–6");
    expect(html).toMatch(/data-testid="court-1-team-[12]-server"/);
    expect(html).toMatchSnapshot();
  });

  it("shows open play's latest completed game and no round number", () => {
    const html = render({ session: { ...session, type: "open_play", name: "Drop-in" }, isOrganizer: true });
    expect(html).toContain('aria-label="View Open Play"');
    expect(html).toContain("Drop-in");
    expect(html).not.toContain("· R");
    expect(html).toContain('data-testid="open-play-latest-game"');
    expect(html).toContain("Eve");
    expect(html).not.toContain('data-testid="current-matchups"');
    expect(html).toMatchSnapshot();
  });

  it("leaves out the matchups and the latest game when there are none", () => {
    expect(render({ matches: [] })).not.toContain('data-testid="current-matchups"');
    expect(render({ session: { ...session, type: "open_play" }, matches: [game("m1", 1, "pending")] })).not.toContain("open-play-latest-game");
  });
});
