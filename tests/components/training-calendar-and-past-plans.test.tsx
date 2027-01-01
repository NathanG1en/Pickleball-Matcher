import React from "react";
import { describe, it, expect, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { TrainingCalendar } from "@/components/training/training-calendar";
import { PastPlansModal } from "@/components/training/past-plans-modal";
import { PersonalTrainingPlanCard } from "@/components/training/personal-training-plan-card";
import { HeaderRecordDrillButton } from "@/components/training/header-record-drill-button";
import { InlineResultLogger } from "@/components/training/inline-result-logger";
import { DrillPreviewDrawer } from "@/components/training/drill-preview-drawer";
import { InMemoryRepositories } from "@/test-support/in-memory-repositories";
import { getWeekNumberFromDate } from "@/lib/domain/training-calculator";
import type {
  ChallengeTemplateRecord,
  PersonalTrainingPlanRecord,
  PersonalTrainingPlanItemRecord,
  TrainingResultRecord,
} from "@/lib/domain/types";

// Mock next/navigation
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const mockChallenges: ChallengeTemplateRecord[] = [
  {
    id: "ch_wall_streak",
    scope: "system",
    slug: "wall-dink-streak",
    title: "Wall Dink Rally Streak",
    description: "Continuous dinks against a practice wall",
    instructions: "Hit dinks against wall",
    skillCategory: "dinking",
    participantFormat: "individual",
    trackingFormat: "highest_score",
    scoreUnit: "dinks",
    higherIsBetter: true,
    defaultTargetGoal: 50,
    recommendedDurationMinutes: 10,
    isActive: true,
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
  },
  {
    id: "ch_drop_accuracy",
    scope: "system",
    slug: "third-shot-drop-target",
    title: "Third Shot Drop Target Test",
    description: "Hit 20 drops into opposing kitchen",
    instructions: "Hit 20 drops",
    skillCategory: "third_shot",
    participantFormat: "individual",
    trackingFormat: "accuracy",
    scoreUnit: "drops",
    higherIsBetter: true,
    defaultTargetGoal: 75,
    recommendedDurationMinutes: 15,
    isActive: true,
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
  },
];

const mockPastPlans: {
  plan: PersonalTrainingPlanRecord;
  items: readonly PersonalTrainingPlanItemRecord[];
  completedChallengeIds: readonly string[];
}[] = [
  {
    plan: {
      id: "ptp_past_1",
      accountId: "acc_1",
      year: 2026,
      weekNumber: 46,
      title: "Third Shot Mastery",
      focusNotes: "Focus on soft paddle grip and trajectory control",
      status: "completed",
      createdAt: new Date("2026-11-15T00:00:00Z"),
      updatedAt: new Date("2026-11-21T00:00:00Z"),
    },
    items: [
      {
        id: "ptpi_1",
        planId: "ptp_past_1",
        challengeId: "ch_wall_streak",
        customGoalDescription: "Reach 50 streak",
        targetBenchmark: 50,
        sortOrder: 0,
        challenge: mockChallenges[0],
      },
      {
        id: "ptpi_2",
        planId: "ptp_past_1",
        challengeId: "ch_drop_accuracy",
        customGoalDescription: "Hit 80% drops",
        targetBenchmark: 80,
        sortOrder: 1,
        challenge: mockChallenges[1],
      },
    ],
    completedChallengeIds: ["ch_wall_streak"],
  },
];

const nowForCalendar = new Date();
const todayMorning = new Date(nowForCalendar.getFullYear(), nowForCalendar.getMonth(), nowForCalendar.getDate(), 10, 0, 0);
const todayMidday = new Date(nowForCalendar.getFullYear(), nowForCalendar.getMonth(), nowForCalendar.getDate(), 11, 0, 0);

const mockTrainingResults: TrainingResultRecord[] = [
  {
    id: "res_1",
    accountId: "acc_1",
    challengeId: "ch_wall_streak",
    scorePrimary: 42,
    metricValue: 42,
    completed: true,
    notes: "Felt very consistent today",
    recordedAt: todayMorning,
    version: 1,
  },
  {
    id: "res_2",
    accountId: "acc_1",
    challengeId: "ch_drop_accuracy",
    scorePrimary: 16,
    scoreSecondary: 20,
    metricValue: 80,
    completed: true,
    notes: "Deep arc, landed softly",
    recordedAt: todayMidday,
    version: 1,
  },
];

describe("Training Calendar (Strava-inspired)", () => {
  it("renders a sign-in prompt when signed out", () => {
    const html = renderToStaticMarkup(
      <TrainingCalendar
        trainingResults={[]}
        challenges={mockChallenges}
        isSignedIn={false}
      />,
    );

    expect(html).toContain("Training Activity Calendar");
    expect(html).toContain("Sign In to View Training Calendar");
    expect(html).toContain("/player-login?returnTo=/training");
  });

  it("renders the zoomed-in weekly calendar strip with flame indicators and full calendar pop-out button", () => {
    const pbs = new Map([["ch_wall_streak", 42]]);
    const html = renderToStaticMarkup(
      <TrainingCalendar
        trainingResults={mockTrainingResults}
        challenges={mockChallenges}
        personalBests={pbs}
        currentStreakWeeks={3}
        isSignedIn={true}
        pastPlans={mockPastPlans}
      />,
    );

    expect(html).toContain("This Week");
    expect(html).toContain('data-testid="open-full-calendar-btn"');
    expect(html).toContain("Calendar");
    expect(html).toContain('data-testid="weekly-calendar-strip"');
    expect(html).toContain('data-testid="week-day-flame-');
    expect(html).toContain('data-testid="calendar-day-inspector"');
    expect(html).not.toContain("Training Week (");
    expect(html).not.toContain("🔥");
  });

  it("displays logged drill attempts and personal best medal for the selected day", () => {
    const pbs = new Map([["ch_wall_streak", 42]]);
    const html = renderToStaticMarkup(
      <TrainingCalendar
        trainingResults={mockTrainingResults}
        challenges={mockChallenges}
        personalBests={pbs}
        currentStreakWeeks={1}
        isSignedIn={true}
      />,
    );

    expect(html).toContain("Wall Dink Rally Streak");
    expect(html).toContain("Third Shot Drop Target Test");
    expect(html).toContain("+ Log Drill");
  });
});

describe("Past Plans Modal", () => {
  it("renders empty state when no past plans exist", () => {
    const html = renderToStaticMarkup(
      <PastPlansModal
        isOpen={true}
        onClose={vi.fn()}
        pastPlans={[]}
      />,
    );

    expect(html).toContain("Past Training Weeks");
    expect(html).toContain("No Past Weeks Yet");
    expect(html).toContain("0 past weeks recorded");
  });

  it("renders past plans with completion progress and drill details", () => {
    const html = renderToStaticMarkup(
      <PastPlansModal
        isOpen={true}
        onClose={vi.fn()}
        pastPlans={mockPastPlans}
      />,
    );

    expect(html).toContain("Past Training Weeks");
    expect(html).toContain("1 past week recorded");
    expect(html).toContain("Third Shot Mastery");
    expect(html).toContain("1 / 2 Drills");
    expect(html).toContain("50% Completed");
    expect(html).toContain("Focus on soft paddle grip");
    expect(html).toContain("View on Training Page →");
    expect(html).toContain("/training?year=2026&amp;week=46");
  });

  it("does not render when closed", () => {
    const html = renderToStaticMarkup(
      <PastPlansModal
        isOpen={false}
        onClose={vi.fn()}
        pastPlans={mockPastPlans}
      />,
    );

    expect(html).toBe("");
  });
});

describe("PersonalTrainingPlanCard with Past Plans & Week Navigation", () => {
  it("renders the Past Weeks button and count", () => {
    const html = renderToStaticMarkup(
      <PersonalTrainingPlanCard
        currentPlan={{
          plan: {
            id: "ptp_current",
            accountId: "acc_1",
            year: 2026,
            weekNumber: 47,
            title: "My Training Week",
            status: "active",
            createdAt: new Date(),
            updatedAt: new Date(),
          },
          items: [],
        }}
        completedChallengeIds={[]}
        isSignedIn={true}
        availableChallenges={mockChallenges}
        pastPlans={mockPastPlans}
      />,
    );

    expect(html).not.toContain('data-testid="past-plans-btn"');
    expect(html).toContain('data-testid="expand-plan-picker-btn"');
    expect(html).toContain('aria-label="Previous training week"');
    expect(html).toContain('aria-label="Next training week"');
  });

  it("omits the redundant viewing past plan banner and displays current week link when isViewingPastPlan is true", () => {
    const html = renderToStaticMarkup(
      <PersonalTrainingPlanCard
        currentPlan={mockPastPlans[0]}
        completedChallengeIds={mockPastPlans[0].completedChallengeIds}
        isSignedIn={true}
        availableChallenges={mockChallenges}
        pastPlans={mockPastPlans}
        isViewingPastPlan={true}
        currentYear={2026}
        currentWeekNumber={46}
      />,
    );

    expect(html).not.toContain('data-testid="viewing-past-plan-banner"');
    expect(html).not.toContain("Viewing Past Plan: Week of");
    expect(html).toContain("Current Week →");
    expect(html).toContain("Third Shot Mastery");
  });

  it("offers Copy Last Week when current week is empty and a prior week has drills", () => {
    const html = renderToStaticMarkup(
      <PersonalTrainingPlanCard
        currentPlan={null}
        completedChallengeIds={[]}
        isSignedIn={true}
        availableChallenges={mockChallenges}
        pastPlans={mockPastPlans}
        currentYear={2026}
        currentWeekNumber={47}
      />,
    );

    expect(html).toContain('data-testid="copy-last-week-btn"');
    expect(html).toContain("Copy Last Week");
    expect(html).not.toContain('data-testid="suggested-skill-picker-btn"');
  });

  it("renders unlogged drills with +10 XP and +bonus, and logged drills with target bullseye icon, PB medal, and native XP readout without attempt counts or Week Complete pill", () => {
    const plan = {
      plan: {
        id: "ptp_quest",
        accountId: "acc_1",
        year: 2026,
        weekNumber: 47,
        title: "Week of Nov 15, 2026 Training Plan",
        status: "active" as const,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
      items: [
        {
          id: "i1",
          planId: "ptp_quest",
          challengeId: mockChallenges[0].id,
          customGoalDescription: null,
          targetBenchmark: 40,
          sortOrder: 0,
          challenge: mockChallenges[0],
        },
        {
          id: "i2",
          planId: "ptp_quest",
          challengeId: mockChallenges[1].id,
          customGoalDescription: null,
          targetBenchmark: 15,
          sortOrder: 1,
          challenge: mockChallenges[1],
        },
      ],
    };

    const partialHtml = renderToStaticMarkup(
      <PersonalTrainingPlanCard
        currentPlan={plan}
        completedChallengeIds={[mockChallenges[0].id]}
        weeklyAttemptCounts={{ [mockChallenges[0].id]: 3 }}
        weeklyDrillXp={{ [mockChallenges[0].id]: 65 }}
        weeklyDrillBonuses={{
          [mockChallenges[0].id]: { hitTarget: true, hitPb: true },
        }}
        isSignedIn={true}
        availableChallenges={mockChallenges}
        currentYear={2026}
        currentWeekNumber={47}
      />,
    );

    // Header & progress row
    expect(partialHtml).toContain("1/2");
    expect(partialHtml).toContain("+65 XP");
    expect(partialHtml).not.toContain('data-testid="week-complete-badge"');

    // Unlogged drill shows "+10 XP" + "+bonus" (never "+10–55 XP")
    expect(partialHtml).toContain("+10 XP");
    expect(partialHtml).toContain("+bonus");
    expect(partialHtml).not.toContain("+10–55 XP");
    expect(partialHtml).not.toContain("+10–40 XP");

    // Logged drill omits attempt count prefix, shows green bullseye target icon beside title, and native XP readout
    expect(partialHtml).not.toContain("3×");
    expect(partialHtml).toContain("Target: 40");
    expect(partialHtml).toContain(`data-testid="drill-target-hit-${mockChallenges[0].id}"`);
    expect(partialHtml).toContain('aria-label="Target hit"');

    // Completing all drills does not render a "Week Complete!" pill
    const completeHtml = renderToStaticMarkup(
      <PersonalTrainingPlanCard
        currentPlan={plan}
        completedChallengeIds={[mockChallenges[0].id, mockChallenges[1].id]}
        weeklyAttemptCounts={{ [mockChallenges[0].id]: 3, [mockChallenges[1].id]: 1 }}
        weeklyDrillXp={{ [mockChallenges[0].id]: 65, [mockChallenges[1].id]: 15 }}
        isSignedIn={true}
        availableChallenges={mockChallenges}
        currentYear={2026}
        currentWeekNumber={47}
      />,
    );

    expect(completeHtml).toContain("2/2");
    expect(completeHtml).toContain("+80 XP");
    expect(completeHtml).not.toContain('data-testid="week-complete-badge"');
    expect(completeHtml).not.toContain("Week Complete!");
  });

  it("renders HeaderRecordDrillButton as a compact lime + button in the training mobile scroll header", () => {
    const html = renderToStaticMarkup(
      <HeaderRecordDrillButton
        planDrills={[{ challenge: mockChallenges[0] }]}
        fallbackChallenges={mockChallenges}
        currentUserId="acc_1"
      />,
    );

    expect(html).toContain('data-testid="header-record-drill-button"');
    expect(html).toContain('aria-label="Log drill attempt"');
    expect(html).toContain("bg-accent");
  });
});

describe("Courtside InlineResultLogger & DrillPreviewDrawer", () => {
  const timedChallenge: ChallengeTemplateRecord = {
    id: "ch_timed_footwork",
    scope: "system",
    slug: "defensive-footwork",
    title: "Defensive Footwork",
    description: "Timed court movement drill",
    instructions: "Touch each corner cone and return to the kitchen line.",
    skillCategory: "resets",
    participantFormat: "individual",
    trackingFormat: "timed",
    scoreUnit: "seconds",
    higherIsBetter: false,
    defaultTargetGoal: 25,
    recommendedDurationMinutes: 8,
    isActive: true,
    createdAt: new Date("2026-01-01"),
    updatedAt: new Date("2026-01-01"),
  };

  it("renders inline Last and PB context plus accuracy presets and live tally", () => {
    const html = renderToStaticMarkup(
      <InlineResultLogger
        challenge={mockChallenges[1]}
        initialOpen={true}
        hideToggleButton={true}
        lastResult={{
          scorePrimary: 14,
          scoreSecondary: 20,
          metricValue: 70,
          dateLabel: "Nov 10",
        }}
        personalBest={85}
      />,
    );

    expect(html).toContain('data-testid="logger-context-ch_drop_accuracy"');
    expect(html).toContain("Last:");
    expect(html).toContain("14/20 (70%)");
    expect(html).toContain("PB:");
    expect(html).toContain("85%");
    expect(html).toContain("Live tally");
    expect(html).toContain('aria-label="Attempt presets"');
  });

  it("renders built-in stopwatch for timed drills", () => {
    const html = renderToStaticMarkup(
      <InlineResultLogger
        challenge={timedChallenge}
        initialOpen={true}
        hideToggleButton={true}
        personalBest={24.2}
      />,
    );

    expect(html).toContain('data-testid="drill-stopwatch-ch_timed_footwork"');
    expect(html).toContain("Start Timer");
    expect(html).toContain("24.2s");
  });

  it("renders help toggle, compact Today date toggle, and Add note toggle inside DrillPreviewDrawer", () => {
    const html = renderToStaticMarkup(
      <DrillPreviewDrawer
        isOpen={true}
        onClose={vi.fn()}
        challenge={timedChallenge}
        personalBest={24.2}
      />,
    );

    expect(html).toContain('data-testid="drawer-help-toggle"');
    expect(html).toContain('aria-label="How to practice"');
    expect(html).toContain('data-testid="toggle-date-btn"');
    expect(html).toContain("Today");
    expect(html).toContain('data-testid="toggle-note-btn"');
    expect(html).toContain("+ Add note");
    expect(html).not.toContain("📅");
  });
});

describe("InMemoryRepositories Past Plans & Results queries", () => {
  it("lists past personal training plans with completed drill ids", async () => {
    const testRecordedAt = new Date("2026-10-06T12:00:00Z");
    const { year: planYear, weekNumber: planWeek } = getWeekNumberFromDate(testRecordedAt);

    const repo = new InMemoryRepositories({
      personalTrainingPlans: [
        {
          id: "plan_old",
          accountId: "acc_test",
          year: planYear,
          weekNumber: planWeek,
          title: "Dink Drill Week",
          status: "completed",
          createdAt: new Date("2026-10-04T00:00:00Z"),
          updatedAt: new Date("2026-10-10T00:00:00Z"),
        },
      ],
      personalTrainingPlanItems: [
        {
          id: "item_1",
          planId: "plan_old",
          challengeId: "ch_wall_streak",
          sortOrder: 0,
        },
      ],
      challengeTemplates: mockChallenges,
      trainingResults: [
        {
          id: "res_old",
          accountId: "acc_test",
          challengeId: "ch_wall_streak",
          scorePrimary: 50,
          metricValue: 50,
          completed: true,
          recordedAt: testRecordedAt,
          version: 1,
        },
      ],
    });

    const plans = await repo.listPersonalTrainingPlans("acc_test");
    expect(plans).toHaveLength(1);
    expect(plans[0].plan.title).toBe("Dink Drill Week");
    expect(plans[0].items).toHaveLength(1);
    expect(plans[0].completedChallengeIds).toEqual(["ch_wall_streak"]);

    const results = await repo.listAccountTrainingResults("acc_test");
    expect(results).toHaveLength(1);
    expect(results[0].id).toBe("res_old");
  });
});
