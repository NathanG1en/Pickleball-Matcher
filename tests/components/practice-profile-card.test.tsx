import React from "react";
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { PracticeProfile, PracticeSkillScore } from "@/lib/domain/practice-profile";
import { PRACTICE_SKILLS } from "@/lib/domain/practice-profile";

vi.mock("@/app/actions/action-context", () => ({ getActionRepository: vi.fn() }));

const { PracticeProfileCard } = await import("@/components/players/practice-profile-card");

function profileWith(scores: Partial<Record<string, number>>, extra: Partial<PracticeProfile> = {}): PracticeProfile {
  const skills: PracticeSkillScore[] = PRACTICE_SKILLS.map(({ key, label }) => {
    const score = scores[key];
    return score === undefined
      ? { key, label, score: null, drillsTried: 0, attempts: 0, lowConfidence: false }
      : { key, label, score, drillsTried: 2, attempts: 5, lowConfidence: false };
  });
  const tested = skills.filter((s) => s.score !== null);
  return {
    skills,
    testedCount: tested.length,
    weakest: tested.length ? tested.reduce((a, b) => ((b.score ?? 1) < (a.score ?? 1) ? b : a)) : null,
    daysSinceLastPractice: 3,
    ...extra,
  };
}

describe("PracticeProfileCard", () => {
  it("is collapsed by default with a one-line summary in the toggle", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard profile={profileWith({ dinking: 0.82, resets: 0.48, volleys: 0.7 })} />,
    );
    expect(html).toMatch(/^<details data-testid="practice-profile"/);
    expect(html).not.toMatch(/<details[^>]*\sopen/);
    expect(html).toMatch(/<summary[^>]*>.*Practice Profile.*3 of 6 skills tested · Focus: Resets 48%.*<\/summary>/s);
  });

  it("summarizes an empty profile when collapsed", () => {
    const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith({}, { daysSinceLastPractice: null })} />);
    expect(html).toContain("No skills tested yet");
  });

  it("shows % of target, untested skills, and links each skill to filtered drills", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard profile={profileWith({ dinking: 0.82, resets: 0.48, volleys: 0.7 })} />,
    );
    expect(html).toContain("Practice Profile");
    expect(html).not.toContain("Only you");
    expect(html).toContain("82%");
    expect(html).toContain("Not tested");
    expect(html).toContain('href="/training?category=dinking"');
    expect(html).toContain('href="/training?category=serving"');
    expect(html).toContain("<polygon");
    expect(html).toContain('role="img"');
    expect(html).toContain("Dinking 82% of target");
    expect(html).toContain("Last practiced 3 days ago.");
  });

  it("suggests the weakest tested skill as the next focus", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard profile={profileWith({ dinking: 0.82, resets: 0.48, volleys: 0.7 })} />,
    );
    expect(html).toContain("Focus next: Resets");
    expect(html).toContain("48% of target, your lowest tested skill.");
    expect(html).toContain("Practice Resets");
  });

  it("suggests an untested skill once every tested skill is at target", () => {
    const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith({ dinking: 1 })} />);
    expect(html).toContain("Try Third Shot next");
  });

  it("celebrates with the pickleball when every skill is at target", () => {
    const allAtTarget = Object.fromEntries(PRACTICE_SKILLS.map(({ key }) => [key, 1]));
    const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith(allAtTarget)} />);
    expect(html).toContain("Every skill is at target");
    expect(html).toContain("Raise the bar with harder goals in your weekly plan.");
    expect(html).toContain('data-testid="practice-profile-ball-celebrate"');
    expect(html).toContain('data-testid="practice-profile-ball"');
    expect(html.match(/class="practice-profile-spark"/g)).toHaveLength(6);
    expect(html).toMatch(/data-testid="practice-focus" class="[^"]*bg-white/);
  });

  it("keeps the plain ball, without the celebration, while a skill still needs work", () => {
    const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith({ dinking: 0.82, resets: 0.48 })} />);
    expect(html).toContain('data-testid="practice-profile-ball"');
    expect(html).not.toContain("practice-profile-ball-celebrate");
  });

  it("invites a first drill when nothing is tested and skips the shape", () => {
    const html = renderToStaticMarkup(
      <PracticeProfileCard profile={profileWith({}, { daysSinceLastPractice: null })} />,
    );
    expect(html).toContain("Start your practice profile");
    expect(html).toContain('href="/training"');
    expect(html).not.toContain("<polygon");
    expect(html).toContain("No drills logged yet.");
  });

  it("doesn't tell someone who practiced long ago to start their profile", () => {
    const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith({}, { daysSinceLastPractice: 74 })} />);
    expect(html).not.toContain("Start your practice profile");
    expect(html).not.toContain("No skills tested yet");
    expect(html).toContain("Nothing scored in the last 60 days");
    expect(html).toContain("Log a drill to refresh your profile.");
    expect(html).toContain("Last practiced 74 days ago.");
  });

  it("explains that win-based practice isn't scored", () => {
    const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith({}, { daysSinceLastPractice: 1 })} />);
    expect(html).not.toContain("Start your practice profile");
    expect(html).toContain("No scored drills yet");
    expect(html).toContain("Win-based games aren&#x27;t scored. Log a drill with a target to score your skills.");
  });

  it("drops the home screen pickleball beside the training button, before and after practice starts", () => {
    for (const days of [null, 74, 1]) {
      const html = renderToStaticMarkup(<PracticeProfileCard profile={profileWith({}, { daysSinceLastPractice: days })} />);
      expect(html).toContain("Go to Training");
      expect(html).toContain('data-testid="practice-profile-ball"');
      expect(html).toContain('aria-label="Bounce pickleball"');
      expect(html).toMatch(/data-testid="practice-focus" class="[^"]*bg-white/);
    }
    const focusHtml = renderToStaticMarkup(
      <PracticeProfileCard profile={profileWith({ dinking: 0.82, resets: 0.48 })} />,
    );
    expect(focusHtml).toContain("Practice Resets");
    expect(focusHtml).toContain('data-testid="practice-profile-ball"');
    expect(focusHtml).toMatch(/data-testid="practice-focus" class="[^"]*bg-white/);
  });
});
