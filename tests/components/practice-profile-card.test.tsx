import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type {
  PracticeProfile,
  PracticeSkillScore,
  SkillHealthLevel,
  SkillTrend,
} from "@/lib/domain/practice-profile";
import { PRACTICE_SKILLS } from "@/lib/domain/practice-profile";

vi.mock("@/app/actions/action-context", () => ({ getActionRepository: vi.fn() }));

const { PracticeProfileCard } = await import("@/components/players/practice-profile-card");

function profileWith(
  entries: Partial<
    Record<
      string,
      {
        attempts: number;
        trend?: SkillTrend;
        drillsTried?: number;
        daysSinceLastAttempt?: number | null;
        healthLevel?: SkillHealthLevel;
      }
    >
  >,
  extra: Partial<PracticeProfile> = {},
): PracticeProfile {
  const maxAttempts = Math.max(0, ...Object.values(entries).map((e) => e?.attempts ?? 0));
  const skills: PracticeSkillScore[] = PRACTICE_SKILLS.map(({ key, label }) => {
    const entry = entries[key];
    const attempts = entry?.attempts ?? 0;
    return {
      key,
      label,
      attempts,
      drillsTried: entry?.drillsTried ?? (attempts > 0 ? Math.min(2, attempts) : 0),
      balanceRatio: maxAttempts > 0 ? attempts / maxAttempts : 0,
      trend: entry?.trend ?? null,
      daysSinceLastAttempt: entry?.daysSinceLastAttempt ?? (attempts > 0 ? 2 : null),
      healthLevel: entry?.healthLevel ?? (attempts > 0 ? 4 : 0),
    };
  });
  const practiced = skills.filter((s) => s.attempts > 0);
  return {
    skills,
    practicedCount: practiced.length,
    maxAttempts,
    mostPracticed: practiced.length ? practiced.reduce((a, b) => (b.attempts > a.attempts ? b : a)) : null,
    leastPracticed: practiced.length ? practiced.reduce((a, b) => (b.attempts < a.attempts ? b : a)) : null,
    daysSinceLastPractice: 3,
    ...extra,
  };
}

describe("PracticeProfileCard", () => {
  it("renders always expanded with X/6 skills practiced and no 30D pill", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard
        profile={profileWith({
          dinking: { attempts: 4, healthLevel: 4 },
          resets: { attempts: 2, healthLevel: 3 },
          volleys: { attempts: 1, healthLevel: 2 },
        })}
      />,
    );
    expect(html).toContain('<section data-testid="practice-profile"');
    expect(html).toContain("Practice Profile");
    expect(html).toContain("3/6 skills practiced");
    expect(html).not.toContain("30D");
    expect(html).not.toContain("<details");
  });

  it("displays weekly streak and total XP on the card header", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard
        profile={profileWith({ dinking: { attempts: 2 } })}
        streakWeeks={4}
        totalXp={1250}
      />,
    );
    expect(html).toContain('data-testid="practice-profile-streak"');
    expect(html).toContain("4 wks");
    expect(html).toContain('data-testid="practice-profile-xp"');
    expect(html).toContain("1,250 XP");
  });

  it("renders the hexagon, 3x2 skill health bars, and links each skill to filtered drills", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard
        profile={profileWith({
          dinking: { attempts: 4, healthLevel: 4 },
          resets: { attempts: 2, healthLevel: 2 },
          volleys: { attempts: 1, healthLevel: 1 },
        })}
      />,
    );
    expect(html).toContain("4 logs");
    expect(html).toContain("2 logs");
    expect(html).toContain("1 log");
    expect(html).toContain('href="/training?category=dinking"');
    expect(html).toContain('href="/training?category=serving"');
    expect(html).toContain("<polygon");
    expect(html).toContain('aria-label="Dinking health: 4 of 4"');
    expect(html).toContain('aria-label="Resets health: 2 of 4"');
    expect(html).toContain('aria-label="Volleys health: 1 of 4"');
    expect(html).toContain('aria-label="Serving health: 0 of 4"');
    expect(html).not.toContain("Rusty");
  });

  it("shows Relly with a speech bubble suggesting an unpracticed skill first", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard profile={profileWith({ strategy: { attempts: 1 } })} />,
    );
    expect(html).toContain("1/6 skills practiced");
    expect(html).toContain('data-relly-pose="training"');
    expect(html).toContain("Zero dinking lately? Let&#x27;s hit the kitchen!");
    expect(html).toContain("Practice Dinking");
    expect(html).toContain('href="/training?category=dinking"');
  });

  it("suggests balancing out the least practiced skill once all 6 skills are logged", () => {
    const entries = Object.fromEntries(
      PRACTICE_SKILLS.map(({ key }) => [key, { attempts: key === "resets" ? 1 : 4 }]),
    );
    const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith(entries)} />);
    expect(html).toContain("6/6 skills practiced");
    expect(html).toContain("Resets needs reps to balance your game!");
    expect(html).toContain("Practice Resets");
  });

  it("celebrates with Relly when all 6 skills have equal practice volume", () => {
    const balanced = Object.fromEntries(PRACTICE_SKILLS.map(({ key }) => [key, { attempts: 2 }]));
    const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith(balanced)} />);
    expect(html).toContain('data-relly-pose="celebrate"');
    expect(html).toContain("All 6 skills balanced!");
  });

  it("invites a first drill when nothing is logged and skips the polygon", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard profile={profileWith({}, { daysSinceLastPractice: null })} />,
    );
    expect(html).toContain("0/6 skills practiced");
    expect(html).toContain('data-relly-pose="wave"');
    expect(html).toContain("Log your first drill to build your practice web!");
    expect(html).toContain('href="/training?tab=library"');
    expect(html).toContain("View Drills");
    expect(html).not.toContain("<polygon");
  });

  it("handles stale profiles with a comeback tip", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard profile={profileWith({}, { daysSinceLastPractice: 45 })} />,
    );
    expect(html).toContain("Ready for a comeback? Log a drill to recharge!");
    expect(html).toContain('href="/training?tab=library"');
    expect(html).toContain("View Drills");
  });
});
