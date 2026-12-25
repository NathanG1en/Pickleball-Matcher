import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CourtFill, courtFillText } from "@/components/moments/court-fill";
import { FlipScore } from "@/components/moments/flip-score";
import { rollKeyframes } from "@/components/moments/rating-ball";
import { RingingBell } from "@/components/moments/ringing-bell";
import { RoundBalls } from "@/components/moments/round-balls";
import { WindMark, windLevel } from "@/components/moments/wind-mark";
import { CourtSize } from "@/components/moments/court-size";
import { BenchScene, ChampionScene, EmptyCourtScene, LostBallScene, NetCordScene, NetScene, OutScene, PaddleRackScene, PaddleTapScene, PartnersScene, RaisedPaddlesScene, RallyScene, ServeScene, WinBallsScene } from "@/components/moments/scenes";
import { WinnerCrown } from "@/components/moments/winner-crown";
import { RouteStatusPage } from "@/components/errors/route-status-page";
import { ResultsEntryView, type MatchScoreEntry } from "@/components/results/results-entry";
import { WaitingForRoundCard } from "@/components/sessions/live/waiting-for-round-card";

describe("court moment drawings", () => {
  it.each([
    ["serve", <ServeScene key="s" viewerServes />],
    ["bench", <BenchScene key="b" />],
    ["rally", <RallyScene key="r" />],
    ["out", <OutScene key="o" />],
    ["net", <NetScene key="n" />],
    ["rack", <PaddleRackScene key="p" />],
    ["tap", <PaddleTapScene key="t" />],
    ["champion", <ChampionScene key="c" />],
    ["cord", <NetCordScene key="nc" />],
    ["wins", <WinBallsScene key="w" wins={3} />],
    ["partners", <PartnersScene key="pa" partners={3} />],
    ["empty", <EmptyCourtScene key="e" />],
    ["lost", <LostBallScene key="l" />],
    ["raise", <RaisedPaddlesScene key="ra" />],
  ])("%s is at rest on the server, hidden from screen readers, inside a labelled replay button", (scene, art) => {
    const html = renderToStaticMarkup(art);
    expect(html).toMatch(/^<button type="button" aria-label="Replay [^"]+"/);
    expect(html).toContain(`data-testid="moment-${scene}"`);
    expect(html).toContain('data-motion="still"');
    expect(html).toContain('aria-hidden="true"');
  });
});

describe("drawings that count something", () => {
  const count = (html: string, className: string) => html.split(className).length - 1;

  it("draws one ball per win and one line per partner, up to a limit", () => {
    const balls = (wins: number) => count(renderToStaticMarkup(<WinBallsScene wins={wins} />), "moment-wins-ball");
    const lines = (partners: number) => count(renderToStaticMarkup(<PartnersScene partners={partners} />), "moment-partners-line");
    expect([balls(1), balls(6), balls(25)]).toEqual([1, 6, 10]);
    expect([lines(1), lines(5), lines(25)]).toEqual([1, 5, 12]);
  });

  it("puts a ball on the court for each player", () => {
    // Each ball is its own svg, inside the court's.
    const players = (size: number) => count(renderToStaticMarkup(<CourtSize size={size} />), "<svg") - 1;
    expect([players(4), players(3), players(2)]).toEqual([4, 3, 2]);
  });

  it("drops players in only on a court that was just added", () => {
    expect(renderToStaticMarkup(<CourtSize size={4} />)).not.toContain("moment-court-fill-ball");
    expect(count(renderToStaticMarkup(<CourtSize size={4} isNew />), "moment-court-fill-ball")).toBe(4);
  });
});

describe("CourtFill", () => {
  it.each([
    [1, "3 more for doubles"],
    [3, "1 more for doubles"],
    [4, "Full court"],
    [5, "3 more for 2 courts"],
    [8, "2 full courts"],
  ])("%i players: %s", (count, text) => expect(courtFillText(count)).toBe(text));

  it("draws one court per four players, at most three, and nothing when empty", () => {
    const courts = (count: number) => renderToStaticMarkup(<CourtFill count={count} />).split('viewBox="0 0 56 28"').length - 1;
    expect([0, 1, 4, 5, 12, 17].map(courts)).toEqual([0, 1, 1, 2, 3, 3]);
  });

  it("does not animate players who were already there", () => {
    expect(renderToStaticMarkup(<CourtFill count={3} />)).not.toContain("moment-court-fill-ball");
  });
});

describe("moments that wait for a change", () => {
  it("FlipScore shows the score without a flip on first render, and the empty label until there is one", () => {
    const html = renderToStaticMarkup(<FlipScore value="11" empty="In Play" />);
    expect(html).toContain("11");
    expect(html).not.toContain("flip-score-flaps");
    expect(renderToStaticMarkup(<FlipScore value="" empty="In Play" />)).toBe("In Play");
  });

  it("WinnerCrown does not drop for a winner that was already recorded", () => {
    expect(renderToStaticMarkup(<WinnerCrown isWinner />)).not.toContain("moment-crown-drop");
  });
});

describe("second batch", () => {
  it("wind reads calm, breezy or windy, and calm balls don't move", () => {
    expect([0, 7, 8, 14, 15, 30].map(windLevel)).toEqual([0, 0, 1, 1, 2, 2]);
    expect(renderToStaticMarkup(<WindMark mph={3} />)).not.toContain("moment-wind-ball");
    expect(renderToStaticMarkup(<WindMark mph={20} />)).toContain("moment-wind-ball");
  });

  it("round balls match the courts done and stay still on load", () => {
    const html = renderToStaticMarkup(<RoundBalls done={[true, false, true]} />);
    expect(html.split("<svg").length - 1).toBe(2);
    expect(html.split("border-dashed").length - 1).toBe(1);
    expect(renderToStaticMarkup(<RoundBalls done={[true, true]} />)).not.toContain("moment-round-ball");
  });

  it("the bell doesn't ring for a setting that was already on", () => {
    expect(renderToStaticMarkup(<RingingBell enabled ready />)).not.toContain("moment-bell-ring");
  });

  it("the rating ball rolls in step with distance and stops on the last point", () => {
    const frames = rollKeyframes([{ x: 0, y: 0 }, { x: 30, y: 40 }, { x: 30, y: 190 }]);
    expect(frames.map(frame => frame.offset)).toEqual([0, 0.25, 1]);
    expect(frames[0].transform).toContain("translate(-30px, -190px)");
    expect(frames[2].transform).toBe("translate(0px, 0px) rotate(0deg)");
  });
});

describe("where the moments appear", () => {
  const match = (scores: [number, number] | null): MatchScoreEntry => ({
    id: "match-1", courtNumber: 1, version: 1,
    team1PlayerIds: ["p1", "p2"], team2PlayerIds: ["p3", "p4"],
    team1Names: ["Player One", "Player Two"], team2Names: ["Player Three", "Player Four"],
    team1Score: scores?.[0] ?? null, team2Score: scores?.[1] ?? null,
    status: scores ? "completed" : "pending",
  });
  const view = (viewer: string, scores: [number, number] | null = null, canManage = false) =>
    renderToStaticMarkup(
      <ResultsEntryView roundId="round-1" roundNumber={1} matches={[match(scores)]} canManage={canManage} viewerPlayerId={viewer} sittingPlayerIds={["p5"]} />,
    );

  it("shows the serve to a player in an unfinished game only", () => {
    expect(view("p1")).toContain("moment-serve");
    expect(view("p1", [11, 4])).not.toContain("moment-serve");
    expect(view("p1", null, true)).not.toContain("moment-serve");
  });

  it("swaps the serve for a paddle tap once the player's game is scored", () => {
    expect(view("p1", [11, 4])).toContain("moment-tap");
    expect(view("p1")).not.toContain("moment-tap");
  });

  it("shows the bench to a player sitting out", () => {
    expect(view("p5")).toContain("moment-bench");
    expect(view("p1")).not.toContain("moment-bench");
  });

  it("shows the rally to waiting players, not to the organizer", () => {
    const card = (canManage: boolean) =>
      renderToStaticMarkup(
        <WaitingForRoundCard canManage={canManage} nextRoundNumber={2} isPending={false} isGeneratingRound={false} onGenerate={() => {}} onAddGame={() => {}} />,
      );
    expect(card(false)).toContain("moment-rally");
    expect(card(true)).not.toContain("moment-rally");
  });

  it("shows the out ball for missing pages and the net for errors", () => {
    expect(renderToStaticMarkup(<RouteStatusPage title="t" description="d" />)).toContain("moment-out");
    expect(renderToStaticMarkup(<RouteStatusPage title="t" description="d" onRetry={() => {}} />)).toContain("moment-net");
  });
});
