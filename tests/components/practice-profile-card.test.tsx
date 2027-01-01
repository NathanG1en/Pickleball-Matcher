import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PracticeProfile, PracticeSkillScore, SkillTrend } from "@/lib/domain/practice-profile";
import { PRACTICE_SKILLS } from "@/lib/domain/practice-profile";

vi.mock("@/app/actions/action-context", () => ({ getActionRepository: vi.fn() }));

const { PracticeProfileCard } = await import("@/components/players/practice-profile-card");

function profileWith(
  entries: Partial<Record<string, { attempts: number; trend?: SkillTrend; drillsTried?: number }>>,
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
  it("is collapsed by default with a one-line balance summary in the toggle", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard
        profile={profileWith({ dinking: { attempts: 4, trend: "pr" }, resets: { attempts: 2 }, volleys: { attempts: 1 } })}
      />,
    );
    expect(html).toMatch(/^<details data-testid="practice-profile"/);
    expect(html).not.toMatch(/<details[^>]*\sopen/);
    expect(html).toMatch(/<summary[^>]*>.*Practice Profile.*3 of 6 skills practiced · Next: Third Shot.*<\/summary>/s);
  });

  it("summarizes an empty profile when collapsed", () => {
    const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith({}, { daysSinceLastPractice: null })} />);
    expect(html).toContain("No drills logged yet");
  });

  it("shows log counts, personal trends, unpracticed skills, and links each skill to filtered drills", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard
        profile={profileWith({
          dinking: { attempts: 4, trend: "pr" },
          resets: { attempts: 2, trend: "up" },
          volleys: { attempts: 1 },
        })}
      />,
    );
    expect(html).toContain("Practice Profile");
    expect(html).toContain("4 logs");
    expect(html).toContain("2 logs");
    expect(html).toContain("1 log");
    expect(html).toContain("New PR");
    expect(html).toContain("↑ Improving");
    expect(html).toContain("Not practiced in 30 days");
    expect(html).toContain('href="/training?category=dinking"');
    expect(html).toContain('href="/training?category=serving"');
    expect(html).toContain("<polygon");
    expect(html).toContain("Dinking 4 logs");
    expect(html).toContain("Last practiced 3 days ago.");
    expect(html).not.toContain("% of target");
  });

  it("suggests an unpracticed skill first when fewer than 6 skills are logged", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard profile={profileWith({ dinking: { attempts: 3 } })} />,
    );
    expect(html).toContain("Try Third Shot next");
    expect(html).toContain("Practice Third Shot");
    expect(html).toContain('data-testid="practice-profile-ball"');
    expect(html).not.toContain("practice-profile-ball-celebrate");
  });

  it("suggests balancing out the least practiced skill once all 6 skills are logged", () => {
    const entries = Object.fromEntries(
      PRACTICE_SKILLS.map(({ key }) => [key, { attempts: key === "resets" ? 1 : 4 }]),
    );
    const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith(entries)} />);
    expect(html).toContain("Balance it out: Resets");
    expect(html).toContain("1 log vs 4 logs for Dinking in the last 30 days.");
    expect(html).toContain("Practice Resets");
  });

  it("celebrates with the pickleball when all 6 skills have equal practice volume", () => {
    const balanced = Object.fromEntries(PRACTICE_SKILLS.map(({ key }) => [key, { attempts: 2 }]));
    const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith(balanced)} />);
    expect(html).toContain("Balanced practice!");
    expect(html).toContain("Every skill got equal reps in the last 30 days.");
    expect(html).toContain('data-testid="practice-profile-ball-celebrate"');
    expect(html).toContain('data-testid="practice-profile-ball"');
    expect(html.match(/class="practice-profile-spark"/g)).toHaveLength(6);
  });

  it("invites a first drill when nothing is logged and skips the shape", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard profile={profileWith({}, { daysSinceLastPractice: null })} />,
    );
    expect(html).toContain("Start your practice profile");
    expect(html).toContain('href="/training?tab=library"');
    expect(html).toContain("View Drills");
    expect(html).not.toContain("Go to Training");
    expect(html).not.toContain("<polygon");
    expect(html).toContain("No drills logged yet.");
  });

  it("handles stale profiles without telling someone who practiced before to start", () => {
    const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith({}, { daysSinceLastPractice: 45 })} />);
    expect(html).not.toContain("Start your practice profile");
    expect(html).toContain("No drills in the last 30 days");
    expect(html).toContain("Log a drill to refresh your balance.");
    expect(html).toContain('href="/training?tab=library"');
    expect(html).toContain("View Drills");
    expect(html).toContain("Last practiced 45 days ago.");
  });
});
