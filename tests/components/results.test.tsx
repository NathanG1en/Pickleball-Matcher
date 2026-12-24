import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

import {
  ResultsEntryView,
  calculateWinnerSelection,
  cancelMatchWarning,
  getMatchWinnerState,
  getViewerRoundState,
  isTiedScore,
  saveAndStartBlocker,
  type MatchScoreEntry,
} from "@/components/results/results-entry";
import { getFirstServingTeam } from "@/lib/rounds/first-serve";

const sampleMatches = [
  {
    id: "m1",
    courtNumber: 1,
    team1Names: ["Alice", "Bob"] as [string, string],
    team2Names: ["Charlie", "Diana"] as [string, string],
    team1Score: 11,
    team2Score: 9,
    status: "completed" as const,
    version: 1,
  },
  {
    id: "m2",
    courtNumber: 2,
    team1Names: ["Evan", "Frank"] as [string, string],
    team2Names: ["Grace", "Hank"] as [string, string],
    team1Score: null,
    team2Score: null,
    status: "cancelled" as const,
    version: 1,
  },
];

describe("ResultsEntryView Component", () => {
  it("renders match score inputs with accessible labels", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
      />
    );

    expect(html).toContain("Court 1");
    expect(html).toContain("Court 2");
    expect(html).toContain('aria-label="Court 1 Team 1 score"');
    expect(html).toContain('aria-label="Court 1 Team 2 score"');
  });

  it("renders a readable Cancel control in court card headers", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
        onCancelMatch={() => {}}
      />
    );

    const cancelButton = html.match(/<button[^>]*aria-label="Cancel match"[^>]*>Cancel<\/button>/)?.[0] ?? "";
    expect(cancelButton).not.toBe("");
    expect(cancelButton).toContain("text-red-700");
    expect(cancelButton).not.toContain("text-danger");
  });

  it("renders cancelled match state clearly", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
      />
    );

    expect(html).toContain("Cancelled");
  });

  it("displays per-court score errors when present", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{ m1: "Pickleball matches cannot end in a tie" }}
      />
    );

    expect(html).toContain("Pickleball matches cannot end in a tie");
    expect(html).toContain('role="alert"');
  });

  it("includes persistent thumb-reachable mobile action area", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
        onSaveAndStartNextRound={() => {}}
      />
    );

    expect(html).toContain("mobile-action-bar");
    expect(html).toContain("Save &amp; Start R2");
  });

  it("renders sitting players in the compact utility strip when sitting players exist", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
        sittingNames={["George", "Hannah"]}
        canManage={true}
      />
    );

    expect(html).toContain("Sitting:");
    expect(html).toContain("George, Hannah");
    expect(html).not.toContain("+ Add Pickup Game");
  });

  it("renders Stats toggle pill in the utility strip when playCountRows is provided", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
        sittingNames={["George", "Hannah"]}
        canManage={true}
        playCountRows={[
          { playerId: "p1", played: 1, sat: 0 },
          { playerId: "p2", played: 0, sat: 1 },
        ]}
      />
    );

    expect(html).toContain("Sitting:");
    expect(html).toContain("George, Hannah");
    expect(html).toContain("Stats");
  });

  it("omits 2v2, 2v1, singles, and Pickup Game labels from court cards and wraps long names on the court", () => {
    const pickupMatches = [
      ...sampleMatches,
      {
        id: "m3",
        courtNumber: 3,
        team1Names: ["Christopher-Alexander Longname", "Julia"] as [string, string],
        team2Names: ["Kevin", "Laura"] as [string, string],
        team1Score: null,
        team2Score: null,
        team1PlayerIds: ["p_viewer", "p_other"] as [string, string],
        team2PlayerIds: ["p_k", "p_l"] as [string, string],
        status: "pending" as const,
        version: 1,
      },
    ];

    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={pickupMatches}
        fieldErrors={{}}
        courtCount={2}
        viewerPlayerId="p_viewer"
        showFirstServer={true}
      />
    );

    expect(html).toContain("Court 3");
    expect(html).not.toContain("Pickup Game");
    expect(html).not.toContain("2v2 · Rated");
    expect(html).not.toContain("2v1 · Unrated");
    expect(html).not.toContain("Singles (Optional)");
    expect(html).toContain("break-words");
    expect(html).toContain(">Christopher-Alexander Longname</span>");
    expect(html).toContain('aria-label="Court 3 Team 1: Christopher-Alexander Longname &amp; Julia"');
  });

  it("puts each team on its own side of the net and marks only the viewer's own name", () => {
    const match: MatchScoreEntry = {
      id: "m_court",
      courtNumber: 1,
      team1Names: ["Alice", "Bob"],
      team2Names: ["Charlie", "Diana"],
      team1PlayerIds: ["p_a", "p_b"],
      team2PlayerIds: ["p_c", "p_d"],
      team1Score: null,
      team2Score: null,
      status: "pending",
      version: 1,
    };
    const html = renderToStaticMarkup(
      <ResultsEntryView roundId="r1" roundNumber={1} matches={[match]} viewerPlayerId="p_d" />
    );
    const [, left, right] = html.split('role="group"');

    expect(left).toContain('aria-label="Court 1 Team 1: Alice &amp; Bob"');
    expect(left).toContain('aria-label="Court 1 Team 1 score"');
    expect(left).not.toContain("YOU");
    expect(right).toContain('aria-label="Court 1 Team 2: Charlie &amp; Diana"');
    expect(right).toContain('aria-label="Court 1 Team 2 score"');
    expect(right.match(/YOU/g)).toHaveLength(1);
    expect(right.indexOf("YOU")).toBeGreaterThan(right.indexOf("Diana"));
  });

  it("stands a singles player across both service boxes", () => {
    const match: MatchScoreEntry = {
      id: "m_singles",
      courtNumber: 1,
      team1Names: ["Alice"],
      team2Names: ["Charlie", "Diana"],
      team1Score: null,
      team2Score: null,
      status: "pending",
      version: 1,
    };
    const html = renderToStaticMarkup(
      <ResultsEntryView roundId="r1" roundNumber={1} matches={[match]} />
    );
    const [, left, right] = html.split('role="group"');

    expect(left).not.toContain("grid-rows-2");
    expect(right).toContain("grid-rows-2");
  });

  it("shows players the scores without inputs, and In Play once until there are any", () => {
    const match: MatchScoreEntry = {
      id: "m_view",
      courtNumber: 1,
      team1Names: ["Alice"],
      team2Names: ["Charlie"],
      team1Score: null,
      team2Score: null,
      status: "pending",
      version: 1,
    };
    const render = (entry: MatchScoreEntry) => renderToStaticMarkup(
      <ResultsEntryView roundId="r1" roundNumber={1} matches={[entry]} canManage={false} />
    );
    const pending = render(match);
    expect(pending.match(/In Play/g)).toHaveLength(1);
    expect(pending).not.toContain("<input");

    const recorded = render({ ...match, team1Score: 11, team2Score: 6, status: "completed" });
    expect(recorded).not.toContain("In Play");
    expect(recorded).not.toContain("<input");
    expect(recorded).toMatch(/bg-accent">11</);
    expect(recorded).toMatch(/bg-white">6</);
  });

  it("flags a tied draft on the card and disables Save & Start Next Round", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={[sampleMatches[0], { ...sampleMatches[1], status: "pending" as const }]}
        fieldErrors={{}}
        scoreDrafts={{ m2: { team1: "11", team2: "11" } }}
        onSubmitResult={() => {}}
        onSaveAndStartNextRound={() => {}}
      />
    );

    expect(html).toContain('data-testid="tie-warning-2"');
    expect(html).toContain("Pickleball matches cannot end in a tie. Change one of the scores.");
    expect(html).not.toContain('data-testid="tie-warning-1"');
    const nextRoundBtn = html.match(/<button[^>]*data-testid="save-and-start-next-round-button"[^>]*>/)?.[0] ?? "";
    expect(nextRoundBtn).toMatch(/\sdisabled([=>\s])/);
  });

  it("treats only matching, filled scores as a tie", () => {
    expect(isTiedScore({ team1: "11", team2: "11" })).toBe(true);
    expect(isTiedScore({ team1: "11", team2: "011" })).toBe(true);
    expect(isTiedScore({ team1: "11", team2: "9" })).toBe(false);
    expect(isTiedScore({ team1: "", team2: "" })).toBe(false);
    expect(isTiedScore({ team1: "11", team2: "" })).toBe(false);
  });

  it("shows Recorded badge on completed court cards without per-card Save/Update buttons", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
        onSubmitResult={() => {}}
      />
    );

    expect(html).toContain("✓ Recorded");
    expect(html).not.toContain("Save Result");
    expect(html).not.toContain("Update Score");
  });

  it("enables Save & Start button when all matches are completed even if already saved", () => {
    // sampleMatches has completed m1 and cancelled m2, but hasUnsavedScores is false
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
        hasUnsavedScores={false}
        onSaveAndStartNextRound={() => {}}
      />
    );

    expect(html).toContain('data-testid="save-and-start-next-round-button"');
    const button = html.match(/<button[^>]*data-testid="save-and-start-next-round-button"[^>]*>/)?.[0] ?? "";
    expect(button).not.toMatch(/\sdisabled([=>\s])/);
  });

  it.each(["", "11", "-1", "1.5"])("blocks an invalid correction %s before Save & Start", team2 => {
    const html = renderToStaticMarkup(<ResultsEntryView roundId="r1" roundNumber={1} matches={sampleMatches} scoreDrafts={{ m1: { team1: "11", team2 } }} onSaveAndStartNextRound={() => {}} />);
    const button = html.match(/<button[^>]*data-testid="save-and-start-next-round-button"[^>]*>/)?.[0] ?? "";
    expect(button).toMatch(/\sdisabled([=>\s])/);
  });

  it("disables Save & Start button if Start is disabled (pending matches lack scores)", () => {
    const pendingMatches = [
      {
        id: "m1",
        courtNumber: 1,
        team1Names: ["Alice", "Bob"] as [string, string],
        team2Names: ["Charlie", "Diana"] as [string, string],
        team1Score: null,
        team2Score: null,
        status: "pending" as const,
        version: 1,
      },
    ];

    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={pendingMatches}
        fieldErrors={{}}
        hasUnsavedScores={true}
        onSaveAndStartNextRound={() => {}}
      />
    );

    expect(html).toContain('data-testid="save-and-start-next-round-button"');
    const button = html.match(/<button[^>]*data-testid="save-and-start-next-round-button"[^>]*>/)?.[0] ?? "";
    expect(button).toMatch(/\sdisabled([=>\s])/);
  });

  it("enables Save & Start button when both Save (new scores exist) and Start (all matches scored) conditions are met", () => {
    const pendingMatchesWithDrafts = [
      {
        id: "m1",
        courtNumber: 1,
        team1Names: ["Alice", "Bob"] as [string, string],
        team2Names: ["Charlie", "Diana"] as [string, string],
        team1Score: null,
        team2Score: null,
        status: "pending" as const,
        version: 1,
      },
    ];

    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={pendingMatchesWithDrafts}
        scoreDrafts={{ m1: { team1: "11", team2: "9" } }}
        fieldErrors={{}}
        hasUnsavedScores={true}
        onSaveAndStartNextRound={() => {}}
      />
    );

    expect(html).toContain('data-testid="save-and-start-next-round-button"');
    const button = html.match(/<button[^>]*data-testid="save-and-start-next-round-button"[^>]*>/)?.[0] ?? "";
    expect(button).not.toMatch(/\sdisabled([=>\s])/);
  });

  it("renders Up Next Lineup Preview and Save & Start Next Round button when upcomingProposal is provided", () => {
    const upcomingProposal = {
      roundNumber: 2,
      seed: 42,
      score: 100,
      courts: [
        {
          courtNumber: 1,
          team1: ["p1", "p2"] as [string, string],
          team2: ["p3", "p4"] as [string, string],
          matchType: "doubles" as const,
        },
      ],
      sitting: ["p5"],
      scoreBreakdown: {
        playingTime: 0,
        consecutiveSit: 0,
        partnerRepeat: 0,
        skillBalance: 0,
        opponentRepeat: 0,
        tieBreak: 0,
        total: 0,
      },
    };
    const playerNames = {
      p1: "Alice",
      p2: "Bob",
      p3: "Charlie",
      p4: "Diana",
      p5: "Evan",
    };

    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
        upcomingProposal={upcomingProposal}
        playerNames={playerNames}
        onSaveAndStartNextRound={() => {}}
      />
    );

    expect(html).toContain("Up Next (R2)");
    expect(html).toContain("Save &amp; Start R2");
    expect(html).toContain('data-testid="save-and-start-next-round-button"');
  });

  it("renders Save & Start Next Round action button without a separate Next Round button", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r3"
        roundNumber={3}
        matches={sampleMatches}
        fieldErrors={{}}
        onSaveAllScores={() => {}}
        onSaveAndStartNextRound={() => {}}
      />
    );

    expect(html).toContain('data-testid="save-and-start-next-round-button"');
    expect(html).not.toContain("Start Round 4");
  });

  it("renders Add Game button with vertical padding and wrapping support for larger mobile font sizes", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
        canManage={true}
        onAddGame={() => {}}
      />
    );

    expect(html).toContain("+ Add Game");
    const addGameButton = html.match(/<button[^>]*>[^<]*<span[^>]*>\+ Add Game<\/span><\/button>/)?.[0] ?? "";
    expect(addGameButton).toContain("min-h-10");
    expect(addGameButton).toContain("py-2");
    expect(addGameButton).toContain("leading-tight");
    expect(addGameButton).not.toContain("whitespace-nowrap");
  });

  it("renders Add Game and Reshuffle with matching matchup confirmation pill styling", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
        canManage={true}
        onAddGame={() => {}}
        onReshuffleRound={() => {}}
      />
    );

    expect(html).toContain("+ Add Game");
    expect(html).toContain("Reshuffle");
    expect(html).toContain('data-testid="reshuffle-matchups-button"');
    expect(html).toContain("shadow-[2px_2px_0px_0px_#000]");
    expect(html).toContain("rounded-xl");
    expect(html).toContain("bg-white");
  });

  it("renders Save & Start R2 when confirmMatchups is false", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
        canManage={true}
        onSaveAndStartNextRound={() => {}}
        confirmMatchups={false}
      />
    );

    expect(html).toContain('data-testid="save-and-start-next-round-button"');
    expect(html).toContain("Save &amp; Start R2");
    expect(html).not.toContain('data-testid="matchup-confirmation-modal"');
  });

  it("renders Review R2 to advance to matchup confirmation and edit when confirmMatchups is true", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={sampleMatches}
        fieldErrors={{}}
        canManage={true}
        onSaveAndStartNextRound={() => {}}
        confirmMatchups={true}
      />
    );

    expect(html).toContain('data-testid="save-and-start-next-round-button"');
    expect(html).toContain("Review R2");
    expect(html).not.toContain('data-testid="matchup-confirmation-modal"');
  });

  it("renders Round {roundNumber} without Results or Score Entry label for managers", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r7"
        roundNumber={7}
        matches={sampleMatches}
        fieldErrors={{}}
        canManage={true}
      />
    );

    expect(html).toContain("Round 7");
    expect(html).not.toContain("Results");
    expect(html).not.toContain("Score Entry");
  });

  it("renders Round {roundNumber} and Live Games label for viewers", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r7"
        roundNumber={7}
        matches={sampleMatches}
        fieldErrors={{}}
        canManage={false}
      />
    );

    expect(html).toContain("Round 7");
    expect(html).not.toContain("Results");
    expect(html).not.toContain("Score Entry");
    expect(html).toContain("Live Games");
  });

  it("renders Round heading, Add Game, and Reshuffle in a wrapping header row", () => {
    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r3"
        roundNumber={3}
        matches={sampleMatches}
        fieldErrors={{}}
        canManage={true}
        onAddGame={() => {}}
        onReshuffleRound={() => {}}
      />
    );

    expect(html).toContain("Round 3");
    expect(html).toContain("+ Add Game");
    expect(html).toContain("Reshuffle");
    expect(html).toContain("flex flex-wrap items-center justify-between gap-2");
  });

  it("does not render an In Play badge for pending matches in score entry", () => {
    const pendingMatches = [
      {
        id: "m3",
        courtNumber: 1,
        team1Names: ["Alice", "Bob"] as [string, string],
        team2Names: ["Charlie", "Diana"] as [string, string],
        team1Score: null,
        team2Score: null,
        status: "pending" as const,
        version: 1,
      },
    ];

    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={pendingMatches}
        fieldErrors={{}}
        canManage={true}
      />
    );

    expect(html).not.toContain("In Play");
  });

  it("renders started and finished timestamps for completed matches", () => {
    const startedAt = "2026-10-10T14:00:00.000Z";
    const completedAt = "2026-10-10T14:15:00.000Z";
    const completedMatches = [
      {
        id: "m_final",
        courtNumber: 1,
        team1Names: ["Alice", "Bob"] as [string, string],
        team2Names: ["Charlie", "Diana"] as [string, string],
        team1Score: 11,
        team2Score: 7,
        status: "completed" as const,
        version: 1,
        startedAt,
        completedAt,
      },
    ];

    const html = renderToStaticMarkup(
      <ResultsEntryView
        roundId="r1"
        roundNumber={1}
        matches={completedMatches}
        fieldErrors={{}}
        canManage={true}
      />
    );

    expect(html).toContain("✓ Recorded");
    expect(html).toContain("Started:");
    expect(html).toContain("Finished:");
    expect(html).toContain(`dateTime="${startedAt}"`);
    expect(html).toContain(`dateTime="${completedAt}"`);
  });

  describe("viewer's own assignment", () => {
    const liveMatches = [
      {
        id: "m1",
        courtNumber: 1,
        team1Names: ["Alice", "Bob"],
        team2Names: ["Charlie", "Diana"],
        team1PlayerIds: ["p-alice", "p-bob"],
        team2PlayerIds: ["p-charlie", "p-diana"],
        team1Score: null,
        team2Score: null,
        status: "pending" as const,
        version: 1,
      },
      {
        id: "m2",
        courtNumber: 2,
        team1Names: ["Evan", "Frank"],
        team2Names: ["Grace", "Hank"],
        team1PlayerIds: ["p-evan", "p-frank"],
        team2PlayerIds: ["p-grace", "p-hank"],
        team1Score: 8,
        team2Score: 11,
        status: "completed" as const,
        version: 2,
      },
    ];

    it("tells a player their court, partner and opponents above the courts", () => {
      const html = renderToStaticMarkup(
        <ResultsEntryView roundId="r1" roundNumber={2} matches={liveMatches} canManage={false} viewerPlayerId="p-diana" />
      );
      expect(html).toContain('data-testid="viewer-round-card"');
      expect(html).toContain("You&#x27;re on Court 1");
      expect(html).toContain("Charlie");
      expect(html).toContain("Alice &amp; Bob");
      expect(html.indexOf("viewer-round-card")).toBeLessThan(html.indexOf('data-testid="court-match-1"'));
      // The viewer's team is marked on the court card too
      expect(html.match(/data-viewer-team="true"/g)).toHaveLength(1);
    });

    it("shows the final result from the viewer's side", () => {
      const state = getViewerRoundState(liveMatches, "p-evan");
      expect(state?.kind).toBe("playing");
      const html = renderToStaticMarkup(
        <ResultsEntryView roundId="r1" roundNumber={2} matches={liveMatches} canManage={false} viewerPlayerId="p-evan" />
      );
      expect(html).toContain("Final · You lost 8–11");
    });

    it("tells a sitting player they are out this round", () => {
      const html = renderToStaticMarkup(
        <ResultsEntryView
          roundId="r1"
          roundNumber={2}
          matches={liveMatches}
          canManage={false}
          viewerPlayerId="p-ivy"
          sittingPlayerIds={["p-ivy"]}
          sittingNames={["Ivy"]}
        />
      );
      expect(html).toContain("You&#x27;re sitting out");
    });

    it("shows nothing extra when the viewer is not in this round or no viewer is known", () => {
      expect(getViewerRoundState(liveMatches, "p-nobody")).toBeNull();
      expect(getViewerRoundState(liveMatches, null)).toBeNull();
    });

    it("keeps the organizer's score screen free of the player card but still marks their team", () => {
      const html = renderToStaticMarkup(
        <ResultsEntryView roundId="r1" roundNumber={2} matches={liveMatches} canManage viewerPlayerId="p-alice" />
      );
      expect(html).not.toContain('data-testid="viewer-round-card"');
      expect(html).toContain('data-viewer-team="true"');
    });
  });

  it("warns that cancelling a final throws away its score and rating changes", () => {
    expect(cancelMatchWarning({ status: "completed", team1Score: 11, team2Score: 8 })).toBe(
      "This removes the 11–8 result and the rating changes from it. It can't be undone.",
    );
    expect(cancelMatchWarning({ status: "pending", team1Score: null, team2Score: null })).toContain("Nobody on this court gets a result");
  });

  it("explains why Save & Start is disabled, naming the courts that still need scores", () => {
    const entries = [
      { id: "a", courtNumber: 1, team1Names: ["A"], team2Names: ["B"], team1Score: 11, team2Score: 4, status: "completed" as const, version: 1 },
      { id: "b", courtNumber: 2, team1Names: ["C"], team2Names: ["D"], team1Score: null, team2Score: null, status: "pending" as const, version: 1 },
      { id: "c", courtNumber: 3, team1Names: ["E"], team2Names: ["F"], team1Score: null, team2Score: null, status: "pending" as const, version: 1 },
      { id: "d", courtNumber: 4, team1Names: ["G"], team2Names: ["H"], team1Score: null, team2Score: null, status: "cancelled" as const, version: 1 },
    ];
    const scores = (m: MatchScoreEntry) => ({ team1: m.team1Score === null ? "" : String(m.team1Score), team2: m.team2Score === null ? "" : String(m.team2Score) });
    expect(saveAndStartBlocker(entries, scores, false)).toBe("Courts 2 and 3 need scores. Enter them, or cancel those games, to start the next round.");
    expect(saveAndStartBlocker(entries.slice(0, 2), scores, false)).toBe("Court 2 needs a score. Enter it, or cancel that game, to start the next round.");
    expect(saveAndStartBlocker([entries[0]!], scores, false)).toBeNull();
    expect(saveAndStartBlocker(entries, scores, true)).toBe("Fix the score errors above to continue.");
  });

  describe("winner selection and autopopulation", () => {
    it("autopopulates 11 for Team 1 and preserves opponent score below 11", () => {
      const result = calculateWinnerSelection(1, { team1: "", team2: "7" });
      expect(result).toEqual({ team1: "11", team2: "7" });
    });

    it("autopopulates 11 for Team 1 and clears opponent score if opponent was 11 or higher", () => {
      const result = calculateWinnerSelection(1, { team1: "", team2: "11" });
      expect(result).toEqual({ team1: "11", team2: "" });

      const resultOvertime = calculateWinnerSelection(1, { team1: "10", team2: "12" });
      expect(resultOvertime).toEqual({ team1: "11", team2: "" });
    });

    it("autopopulates 11 for Team 2 and preserves opponent score below 11", () => {
      const result = calculateWinnerSelection(2, { team1: "8", team2: "" });
      expect(result).toEqual({ team1: "8", team2: "11" });
    });

    it("autopopulates 11 for Team 2 and clears opponent score if opponent was 11 or higher", () => {
      const result = calculateWinnerSelection(2, { team1: "11", team2: "" });
      expect(result).toEqual({ team1: "", team2: "11" });

      const resultOvertime = calculateWinnerSelection(2, { team1: "13", team2: "11" });
      expect(resultOvertime).toEqual({ team1: "", team2: "11" });
    });

    it("accurately detects winning team state", () => {
      expect(getMatchWinnerState({ team1: "11", team2: "" })).toEqual({ isT1Winner: true, isT2Winner: false });
      expect(getMatchWinnerState({ team1: "", team2: "11" })).toEqual({ isT1Winner: false, isT2Winner: true });
      expect(getMatchWinnerState({ team1: "11", team2: "9" })).toEqual({ isT1Winner: true, isT2Winner: false });
      expect(getMatchWinnerState({ team1: "8", team2: "11" })).toEqual({ isT1Winner: false, isT2Winner: true });
      expect(getMatchWinnerState({ team1: "11", team2: "11" })).toEqual({ isT1Winner: false, isT2Winner: false });
      expect(getMatchWinnerState({ team1: "", team2: "" })).toEqual({ isT1Winner: false, isT2Winner: false });
      expect(getMatchWinnerState({ team1: "9", team2: "" })).toEqual({ isT1Winner: false, isT2Winner: false });
    });

    it("renders Winner selection buttons for managers with crown icons and prominent styling", () => {
      const pendingMatch = [
        {
          id: "m_live",
          courtNumber: 1,
          team1Names: ["Alice", "Bob"] as [string, string],
          team2Names: ["Charlie", "Diana"] as [string, string],
          team1Score: null,
          team2Score: null,
          status: "pending" as const,
          version: 1,
        },
      ];

      const html = renderToStaticMarkup(
        <ResultsEntryView
          roundId="r1"
          roundNumber={1}
          matches={pendingMatch}
          fieldErrors={{}}
          canManage={true}
        />
      );

      expect(html).toContain('data-testid="court-1-team-1-winner-button"');
      expect(html).toContain('data-testid="court-1-team-2-winner-button"');
      expect(html).toContain('aria-label="Select Court 1 Team 1 as Winner"');
      expect(html).toContain('aria-label="Select Court 1 Team 2 as Winner"');
      expect(html).toContain(">Win<");
      expect(html).toContain("bg-warning");
    });

    it("renders Won button active for winning team and Win for trailing team", () => {
      const html = renderToStaticMarkup(
        <ResultsEntryView
          roundId="r1"
          roundNumber={1}
          matches={sampleMatches}
          fieldErrors={{}}
          canManage={true}
        />
      );

      // Court 1 has m1 with scores 11-9 (Team 1 won)
      expect(html).toContain('data-testid="court-1-team-1-winner-button"');
      expect(html).toContain('data-testid="court-1-team-2-winner-button"');
      expect(html).toContain("bg-black text-accent");
      expect(html).toContain(">Won<");

      // Court 2 has m2 which is cancelled, so it does not render winner buttons
      expect(html).not.toContain('data-testid="court-2-team-1-winner-button"');
      expect(html).not.toContain('data-testid="court-2-team-2-winner-button"');
    });

    it("does not render Winner selection buttons when canManage is false", () => {
      const html = renderToStaticMarkup(
        <ResultsEntryView
          roundId="r1"
          roundNumber={1}
          matches={sampleMatches}
          fieldErrors={{}}
          canManage={false}
        />
      );

      expect(html).not.toContain('data-testid="court-1-team-1-winner-button"');
      expect(html).not.toContain('data-testid="court-1-team-2-winner-button"');
    });
  });

  describe("First server indicator", () => {
    it("picks a deterministic serving team from the match and renders it on active court cards and viewer card", () => {
      const liveMatches: MatchScoreEntry[] = [
        {
          id: "match-serve-1",
          courtNumber: 1,
          team1Names: ["Alice", "Bob"],
          team2Names: ["Charlie", "Diana"],
          team1PlayerIds: ["p-alice", "p-bob"],
          team2PlayerIds: ["p-charlie", "p-diana"],
          team1Score: null,
          team2Score: null,
          status: "pending",
          version: 1,
        },
        {
          id: "match-serve-2",
          courtNumber: 2,
          team1Names: ["Evan", "Fay"],
          team2Names: ["Gus", "Hana"],
          team1PlayerIds: ["p-evan", "p-fay"],
          team2PlayerIds: ["p-gus", "p-hana"],
          team1Score: 11,
          team2Score: 8,
          status: "completed",
          version: 1,
        },
      ];

      const servingTeam = getFirstServingTeam(liveMatches[0].id);
      expect([1, 2]).toContain(servingTeam);
      expect(getFirstServingTeam(liveMatches[0].id)).toBe(servingTeam);

      const organizerHtml = renderToStaticMarkup(
        <ResultsEntryView
          roundId="r1"
          roundNumber={1}
          matches={liveMatches}
          viewerPlayerId="p-alice"
          canManage={true}
        />,
      );

      // Active court 1 shows Serves first on the chosen team; completed court 2 does not
      expect(organizerHtml).toContain(`data-testid="court-1-team-${servingTeam}-server"`);
      expect(organizerHtml).toContain("Serves first");
      expect(organizerHtml).not.toContain('data-testid="court-2-team-1-server"');
      expect(organizerHtml).not.toContain('data-testid="court-2-team-2-server"');

      // Player view (canManage=false) also shows which team serves first in ViewerRoundCard
      const playerHtml = renderToStaticMarkup(
        <ResultsEntryView
          roundId="r1"
          roundNumber={1}
          matches={liveMatches}
          viewerPlayerId="p-alice"
          canManage={false}
        />,
      );
      const expectedViewerText = servingTeam === 1 ? "Your team serves first" : "Opponents serve first";
      expect(playerHtml).toContain(
        `<dt class="font-bold text-black/70">Serve</dt><dd class="font-black text-black">${expectedViewerText}</dd>`,
      );

      // When showFirstServer is false, neither court cards nor ViewerRoundCard show Serves first
      const hiddenHtml = renderToStaticMarkup(
        <ResultsEntryView
          roundId="r1"
          roundNumber={1}
          matches={liveMatches}
          viewerPlayerId="p-alice"
          canManage={false}
          showFirstServer={false}
        />,
      );
      expect(hiddenHtml).not.toContain("Serves first");
      expect(hiddenHtml).not.toContain("serves first");
      expect(hiddenHtml).not.toContain("serve first");
    });
  });
});
