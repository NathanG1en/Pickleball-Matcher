import React from "react";
import Link from "next/link";
import { getActionRepository } from "@/app/actions/action-context";
import {
  PRACTICE_PROFILE_WINDOW_DAYS,
  computePracticeProfile,
  getPracticeProfileState,
  type PracticeProfile,
  type PracticeSkillScore,
  type SkillHealthLevel,
} from "@/lib/domain/practice-profile";
import { ArrowRightIcon, FlameIcon, ZapIcon } from "@/components/ui/icons";
import { RellyMascot, type RellyPose } from "@/components/ui/relly-mascot";

const trainingHref = (key: string) => `/training?category=${key}`;

const logLabel = (count: number) => `${count} ${count === 1 ? "log" : "logs"}`;

// Hexagon geometry (SVG user units).
const W = 372; // wide enough that side labels like "Third Shot" never clip
const H = 264;
const CX = W / 2;
const CY = 132;
const R = 86;

function axisPoint(index: number, radius: number) {
  const angle = ((-90 + index * 60) * Math.PI) / 180;
  return { x: CX + radius * Math.cos(angle), y: CY + radius * Math.sin(angle) };
}

function ringPath(fraction: number) {
  return (
    Array.from({ length: 6 }, (_, i) => axisPoint(i, R * fraction))
      .map((p, i) => `${i === 0 ? "M" : "L"}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(" ") + " Z"
  );
}

function SkillHexagon({ skills }: { readonly skills: readonly PracticeSkillScore[] }) {
  const practiced = skills
    .map((s, i) => ({ s, i }))
    .filter(({ s }) => s.attempts > 0)
    .map(({ s, i }) => ({ skill: s, index: i, ...axisPoint(i, R * Math.max(0.08, s.balanceRatio)) }));

  const webPoints = skills.map((s, i) =>
    axisPoint(i, s.attempts === 0 ? 0 : R * Math.max(0.08, s.balanceRatio)),
  );

  const summary = skills
    .map((s) => `${s.label} ${s.attempts === 0 ? "not practiced" : logLabel(s.attempts)}`)
    .join(", ");

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="w-full max-w-[356px] h-auto mx-auto"
      role="img"
      aria-label={`Practice balance: ${summary}.`}
    >
      {/* Outer ring = most-practiced skill; inner ring = half as often */}
      <path
        className="practice-profile-ring"
        d={ringPath(1)}
        pathLength={1}
        strokeDasharray="1"
        fill="var(--color-canvas)"
        stroke="var(--color-ink)"
        strokeWidth="2"
      />
      <path d={ringPath(0.5)} fill="none" stroke="var(--color-divider)" strokeWidth="1.5" />

      {/* Spokes: solid for practiced skills, dashed for unpracticed */}
      {skills.map((s, i) => {
        const end = axisPoint(i, R);
        return (
          <line
            key={s.key}
            x1={CX}
            y1={CY}
            x2={end.x}
            y2={end.y}
            stroke={s.attempts === 0 ? "var(--color-ink)" : "var(--color-divider)"}
            strokeOpacity={s.attempts === 0 ? 0.65 : 1}
            strokeWidth="1.5"
            strokeDasharray={s.attempts === 0 ? "3 4" : undefined}
          />
        );
      })}

      {/* Lime web connecting all 6 axes (unpracticed skills sit at 0) */}
      {practiced.length > 0 && (
        <polygon
          className="practice-profile-shape"
          style={{ transformOrigin: `${CX}px ${CY}px` }}
          points={webPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
          fill="var(--color-accent)"
          fillOpacity="0.6"
          stroke="var(--color-ink)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
      )}
      {practiced.map((p) => (
        <circle
          key={p.skill.key}
          className="practice-profile-dot"
          style={{ "--practice-i": p.index } as React.CSSProperties}
          cx={p.x}
          cy={p.y}
          r="5"
          fill="var(--color-accent)"
          stroke="var(--color-ink)"
          strokeWidth="2"
        />
      ))}

      {/* Axis labels link to the matching drills */}
      {skills.map((s, i) => {
        const p = axisPoint(i, R + 24);
        const anchor = Math.abs(p.x - CX) < 4 ? "middle" : p.x > CX ? "start" : "end";
        const top = p.y < CY - R;
        const bottom = p.y > CY + R;
        const nameY = top ? p.y - 10 : bottom ? p.y + 2 : p.y - 3;
        return (
          <a
            key={s.key}
            href={trainingHref(s.key)}
            aria-label={`Practice ${s.label}`}
            className="practice-profile-label"
            style={{ "--practice-i": i } as React.CSSProperties}
          >
            <text x={p.x} y={nameY} textAnchor={anchor} fontSize="13" fontWeight="700" className="fill-black">
              {s.label}
            </text>
            <text
              x={p.x}
              y={nameY + 15}
              textAnchor={anchor}
              fontSize="12"
              fontWeight="700"
              className={s.attempts === 0 ? "fill-neutral-500" : "fill-neutral-600"}
            >
              {s.attempts === 0 ? "0 logs" : logLabel(s.attempts)}
            </text>
          </a>
        );
      })}
    </svg>
  );
}

function getFocusTip(profile: PracticeProfile): {
  readonly message: string;
  readonly pose: RellyPose;
  readonly href: string | null;
  readonly cta: string | null;
} {
  const unpracticed = profile.skills.find((s) => s.attempts === 0);
  const state = getPracticeProfileState(profile);

  if (state === "never") {
    return {
      message: "Log your first drill to build your practice web!",
      pose: "wave",
      href: "/training?tab=library",
      cta: "View Drills",
    };
  }
  if (state === "stale" || profile.practicedCount === 0) {
    return {
      message: "Ready for a comeback? Log a drill to recharge!",
      pose: "training",
      href: "/training?tab=library",
      cta: "View Drills",
    };
  }
  if (unpracticed) {
    const prompt =
      unpracticed.key === "dinking"
        ? "Zero dinking lately? Let's hit the kitchen!"
        : `Zero ${unpracticed.label.toLowerCase()} lately? Let's get reps in!`;
    return {
      message: prompt,
      pose: "training",
      href: trainingHref(unpracticed.key),
      cta: `Practice ${unpracticed.label}`,
    };
  }
  if (
    profile.leastPracticed &&
    profile.mostPracticed &&
    profile.leastPracticed.attempts < profile.mostPracticed.attempts
  ) {
    return {
      message: `${profile.leastPracticed.label} needs reps to balance your game!`,
      pose: "training",
      href: trainingHref(profile.leastPracticed.key),
      cta: `Practice ${profile.leastPracticed.label}`,
    };
  }
  return {
    message: "All 6 skills balanced! Keep the streak rolling.",
    pose: "celebrate",
    href: null,
    cta: null,
  };
}

function RellyTipBubble({ profile }: { readonly profile: PracticeProfile }) {
  const tip = getFocusTip(profile);

  return (
    <div
      data-testid="practice-focus"
      className="practice-profile-focus flex items-center gap-3 sm:gap-4"
    >
      <RellyMascot pose={tip.pose} size="sm" className="shrink-0" />

      <div className="relative flex-1 min-w-0 rounded-2xl border-2 border-black bg-white px-4 py-3">
        {/* Speech bubble tail pointing left toward Relly */}
        <span
          aria-hidden="true"
          className="absolute -left-[8px] top-6 h-3.5 w-3.5 rotate-45 border-b-2 border-l-2 border-black bg-white"
        />

        <p className="text-sm sm:text-[15px] font-extrabold leading-snug text-black">
          {tip.message}
        </p>

        {tip.href && tip.cta && (
          <div className="mt-2.5">
            <Link
              href={tip.href}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border-2 border-black bg-accent hover:bg-accent-hover px-4 py-1.5 text-xs sm:text-sm font-black text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow]"
            >
              <span>{tip.cta}</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

const HEALTH_SLOTS = [1, 2, 3, 4] as const;

function SkillHealthBar({
  level,
  label,
}: {
  readonly level: SkillHealthLevel;
  readonly label: string;
}) {
  return (
    <span
      role="img"
      aria-label={`${label} health: ${level} of 4`}
      data-health-level={level}
      className="inline-flex items-center gap-[2px] rounded-full border border-black/25 bg-neutral-100 px-1 py-[2px] shrink-0"
    >
      {HEALTH_SLOTS.map((slot) => (
        <span
          key={slot}
          aria-hidden="true"
          className={`h-1.5 w-2.5 rounded-full transition-colors ${
            slot <= level ? "bg-accent border border-black/50" : "bg-neutral-200"
          }`}
        />
      ))}
    </span>
  );
}

function SkillHealthTile({ skill }: { readonly skill: PracticeSkillScore }) {
  return (
    <li>
      <Link
        href={trainingHref(skill.key)}
        data-testid={`practice-skill-${skill.key}`}
        className="flex min-h-[44px] items-center justify-between gap-2 rounded-xl border-2 border-black bg-white hover:bg-neutral-50 px-3 py-2 shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5 active:shadow-[1px_1px_0px_0px_#000] transition-[transform,background-color,box-shadow] touch-manipulation"
      >
        <span className="text-xs sm:text-sm font-extrabold text-black truncate">
          {skill.label}
        </span>
        <SkillHealthBar level={skill.healthLevel} label={skill.label} />
      </Link>
    </li>
  );
}

/** Always-expanded Practice Profile card; load data with loadPracticeProfile. */
export function PracticeProfileCard({
  profile,
  streakWeeks = 0,
  totalXp = 0,
}: {
  readonly profile: PracticeProfile;
  readonly streakWeeks?: number;
  readonly totalXp?: number;
}) {
  return (
    <section
      data-testid="practice-profile"
      className="practice-profile rounded-2xl border-2 border-black bg-surface p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-xl sm:text-2xl font-black uppercase text-black leading-none">
            Practice Profile
          </h2>
          <p
            data-testid="practice-profile-summary"
            className="mt-1 text-xs sm:text-sm font-bold text-neutral-600 tabular-nums"
          >
            {`${profile.practicedCount}/${profile.skills.length} skills practiced`}
          </p>
        </div>

        <div className="flex items-center gap-3.5 shrink-0">
          <span
            data-testid="practice-profile-streak"
            aria-label={`${streakWeeks} ${streakWeeks === 1 ? "week" : "weeks"} streak`}
            className="inline-flex items-center gap-1 font-display text-base sm:text-lg font-black uppercase tracking-tight text-black tabular-nums"
          >
            <FlameIcon className="w-4 h-4 text-orange-500 shrink-0" />
            <span>{`${streakWeeks} ${streakWeeks === 1 ? "wk" : "wks"}`}</span>
          </span>
          <span
            data-testid="practice-profile-xp"
            aria-label={`${totalXp.toLocaleString("en-US")} total XP`}
            className="inline-flex items-center gap-1 font-display text-base sm:text-lg font-black uppercase tracking-tight text-black tabular-nums"
          >
            <ZapIcon className="w-4 h-4 fill-accent text-black shrink-0" />
            <span>{`${totalXp.toLocaleString("en-US")} XP`}</span>
          </span>
        </div>
      </div>

      <SkillHexagon skills={profile.skills} />

      <RellyTipBubble profile={profile} />

      <div className="border-t border-black/10 pt-4">
        <ul className="grid grid-cols-2 gap-2.5">
          {profile.skills.map((skill) => (
            <SkillHealthTile key={skill.key} skill={skill} />
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Loads the signed-in player's recent training results and computes their practice profile. */
export async function loadPracticeProfile(accountId: string): Promise<PracticeProfile> {
  const repo = getActionRepository();
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (PRACTICE_PROFILE_WINDOW_DAYS - 1));

  const [results, systemChallenges, latest] = await Promise.all([
    repo.listAccountTrainingResultsSince(accountId, since),
    repo.listChallengeTemplates(),
    repo.getPlayerLatestTrainingResults(accountId),
  ]);
  const knownIds = new Set(systemChallenges.map((c) => c.id));
  const missingIds = [...new Set(results.map((r) => r.challengeId))].filter((id) => !knownIds.has(id));
  const extraChallenges = missingIds.length > 0
    ? (await Promise.all(missingIds.map((id) => repo.getChallengeTemplate(id)))).filter(
        (c): c is NonNullable<typeof c> => c !== null,
      )
    : [];
  const challenges = [...systemChallenges, ...extraChallenges];

  const lastPracticedAt = [...latest.values()].reduce<Date | null>(
    (max, r) => (!max || r.recordedAt > max ? r.recordedAt : max),
    null,
  );
  return computePracticeProfile({ results, challenges, lastPracticedAt });
}
