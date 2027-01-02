import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { InlineResultLogger } from "@/components/training/inline-result-logger";
import { PartnerScoreCard } from "@/components/training/partner-score-card";
import { DrillTrendChart } from "@/components/training/drill-trend-chart";
import { DrillPreviewDrawer } from "@/components/training/drill-preview-drawer";
import { buildDailyBestSeries } from "@/lib/domain/training-history";
import type { ChallengeTemplateRecord } from "@/lib/domain/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

vi.mock("@/app/actions/training", () => ({
  recordTrainingResultAction: vi.fn(),
  deleteTrainingResultAction: vi.fn(),
}));

const accuracyDrill: ChallengeTemplateRecord = {
  id: "ch_drop",
  scope: "system",
  slug: "drop-target",
  title: "Drop Target",
  description: "Hit drops",
  instructions: "Drop it",
  skillCategory: "third_shot",
  participantFormat: "individual",
  trackingFormat: "accuracy",
  scoreUnit: "drops",
  higherIsBetter: true,
  defaultTargetGoal: 70,
  isActive: true,
  createdAt: new Date("2026-01-01"),
  updatedAt: new Date("2026-01-01"),
};

describe("InlineResultLogger inputs and partner selector", () => {
  it("pre-fills inputs from lastResult without rendering Last time or Record Attempt header", () => {
    const html = renderToStaticMarkup(
      <InlineResultLogger
        challenge={accuracyDrill}
        initialOpen
        hideToggleButton
        lastResult={{ scorePrimary: 16, scoreSecondary: 25, metricValue: 64, dateLabel: "Nov 18" }}
      />,
    );
    expect(html).not.toContain("Last time");
    expect(html).not.toContain("Record Attempt");
    expect(html).not.toContain("First attempt. This will be your starting point.");
    expect(html).toMatch(/id="shots-in-ch_drop"[^>]*value="16"/);
    expect(html).toMatch(/id="total-shots-ch_drop"[^>]*value="25"/);
  });

  it("renders Record <units> for highest_score drills and hides partner selector for non-partner drills", () => {
    const soloDrill: ChallengeTemplateRecord = {
      ...accuracyDrill,
      id: "ch_wall",
      participantFormat: "individual",
      trackingFormat: "highest_score",
      scoreUnit: "dinks",
    };
    const html = renderToStaticMarkup(
      <InlineResultLogger
        challenge={soloDrill}
        rosterPlayers={[{ id: "p2", name: "Sally Softgame" }]}
        initialOpen
        hideToggleButton
      />,
    );
    expect(html).toContain("Record dinks");
    expect(html).not.toContain("Streak / Score");
    expect(html).not.toContain("+ Add partner");
    expect(html).not.toContain("partner-score-card-");
  });

  it("collapses partner behind + Add partner trigger by default for partner drills", () => {
    const partnerDrill: ChallengeTemplateRecord = {
      ...accuracyDrill,
      participantFormat: "partner",
    };
    const html = renderToStaticMarkup(
      <InlineResultLogger
        challenge={partnerDrill}
        rosterPlayers={[{ id: "p2", name: "Sally Softgame" }]}
        initialOpen
        hideToggleButton
        drawerMode
      />,
    );
    expect(html).toContain("+ Add partner");
    expect(html).toContain("+ Add note");
    expect(html).not.toContain("Partner / Co-Participant");
    expect(html).not.toContain('data-testid="partner-score-card-ch_drop"');
  });

  it("renders unified PartnerScoreCard with searchable picker when unselected and compact stepper when selected", () => {
    const driveDrill: ChallengeTemplateRecord = {
      ...accuracyDrill,
      id: "ch_drives",
      participantFormat: "partner",
      trackingFormat: "highest_score",
      scoreUnit: "drives",
    };

    const searchHtml = renderToStaticMarkup(
      <PartnerScoreCard
        challenge={driveDrill}
        rosterPlayers={[
          { id: "p2", name: "Lihua tan", username: "lihua" },
          { id: "p3", name: "Sally Softgame" },
        ]}
        selectedPartnerId=""
        onSelectPartner={() => {}}
        onClearPartner={() => {}}
        partnerScoreInput="0"
        onChangePartnerScore={() => {}}
        partnerAttemptsInput=""
        onChangePartnerAttempts={() => {}}
        defaultAttempts={20}
      />,
    );
    expect(searchHtml).toContain('placeholder="Search partner..."');
    expect(searchHtml).toContain('role="listbox"');
    expect(searchHtml).toContain("Lihua tan");
    expect(searchHtml).toContain("@lihua");
    expect(searchHtml).toContain("Sally Softgame");

    const selectedHtml = renderToStaticMarkup(
      <PartnerScoreCard
        challenge={driveDrill}
        rosterPlayers={[{ id: "p2", name: "Lihua tan" }]}
        selectedPartnerId="p2"
        onSelectPartner={() => {}}
        onClearPartner={() => {}}
        partnerScoreInput="8"
        onChangePartnerScore={() => {}}
        partnerAttemptsInput=""
        onChangePartnerAttempts={() => {}}
        defaultAttempts={20}
      />,
    );
    expect(selectedHtml).toContain('data-testid="partner-score-card-ch_drives"');
    expect(selectedHtml).toContain("Partner");
    expect(selectedHtml).toContain("Lihua tan");
    expect(selectedHtml).toContain('aria-label="Remove partner"');
    expect(selectedHtml).toContain("Drives");
    expect(selectedHtml).toMatch(/id="partner-score-ch_drives"[^>]*value="8"/);
    expect(selectedHtml).not.toContain("How many");
  });
});

describe("DrillTrendChart", () => {
  const points = buildDailyBestSeries(
    [
      { id: "a", challengeId: "ch_drop", scorePrimary: 13, metricValue: 65, completed: true, recordedAt: new Date(2026, 10, 3, 9), version: 1 },
      { id: "b", challengeId: "ch_drop", scorePrimary: 16, metricValue: 80, completed: true, recordedAt: new Date(2026, 10, 24, 9), version: 1 },
    ],
    true,
  );

  it("labels dates, the target line, and an accessible summary", () => {
    const html = renderToStaticMarkup(
      <DrillTrendChart challenge={accuracyDrill} points={points} now={new Date(2026, 10, 24, 18)} />,
    );
    expect(html).toContain('role="img"');
    expect(html).toContain("Best result per day from Nov 3 to Nov 24: 65% to 80%. Target 70%.");
    expect(html).toContain("Target: 70");
    expect(html).toContain("Nov 3");
    expect(html).toContain("Nov 24");
  });

  it("renders nothing until there are two days of data", () => {
    const html = renderToStaticMarkup(
      <DrillTrendChart challenge={accuracyDrill} points={points.slice(0, 1)} />,
    );
    expect(html).toBe("");
  });
});

describe("DrillPreviewDrawer", () => {
  it("defaults to the Log Attempt tab and renders X of Y counter with steppers for multiple drills", () => {
    const secondDrill: ChallengeTemplateRecord = {
      ...accuracyDrill,
      id: "ch_dink",
      title: "Crosscourt Dink",
    };
    const html = renderToStaticMarkup(
      <DrillPreviewDrawer
        isOpen={true}
        onClose={() => {}}
        drills={[
          { challenge: accuracyDrill, targetBenchmark: 75 },
          { challenge: secondDrill, targetBenchmark: 40 },
        ]}
        activeIndex={0}
        onSelectIndex={() => {}}
      />,
    );

    expect(html).toContain("Drop Target");
    expect(html).toContain('data-testid="bottom-sheet-footer"');
    expect(html).toContain('data-testid="drill-carousel-counter"');
    expect(html).toContain("1 of 2");
    expect(html).toContain('aria-label="Previous drill"');
    expect(html).toContain('aria-label="Next drill"');
    expect(html).not.toContain('aria-label="Go to Drop Target"');
    expect(html).toContain("Log Attempt");
    expect(html).toContain("History");
    expect(html).toContain("Save Attempt");
  });

  it("renders personal best, recent results, partner, and full history link on History tab", () => {
    const html = renderToStaticMarkup(
      <DrillPreviewDrawer
        isOpen={true}
        onClose={() => {}}
        challenge={accuracyDrill}
        initialTab="history"
        personalBest={80}
        recentResults={[
          {
            id: "r1",
            challengeId: "ch_drop",
            scorePrimary: 16,
            scoreSecondary: 20,
            metricValue: 80,
            completed: true,
            notes: "Felt dialed in",
            recordedAt: new Date(2026, 10, 24, 9),
            version: 1,
            participants: [
              { id: "p1", resultId: "r1", playerId: "pl2", role: "partner", playerName: "Sally Softgame", scorePrimary: 14, scoreSecondary: 20, metricValue: 70 },
            ],
          },
        ]}
      />,
    );

    expect(html).toContain("Drop Target");
    expect(html).toContain("Personal Best");
    expect(html).toContain("80%");
    expect(html).toContain('data-testid="target-hit-r1"');
    expect(html).toContain('data-target-hit="true"');
    expect(html).toContain("Edit");
    expect(html).toContain("Delete");
    expect(html).toContain("w/ Sally Softgame: 14/20");
    expect(html).toContain("Felt dialed in");
    expect(html).toContain("View Full History →");
    expect(html).toContain("/training/drills/ch_drop");
  });

  it("renders empty state on History tab when no results exist", () => {
    const html = renderToStaticMarkup(
      <DrillPreviewDrawer
        isOpen={true}
        onClose={() => {}}
        challenge={accuracyDrill}
        initialTab="history"
        personalBest={null}
        recentResults={[]}
      />,
    );

    expect(html).toContain('data-testid="drawer-history-empty"');
    expect(html).toContain("No attempts logged yet.");
    expect(html).toContain("Your first score sets your starting point.");
    expect(html).toContain("Log First Attempt");
    expect(html).toContain("View Full History →");
    expect(html).toContain("/training/drills/ch_drop");
  });
});
