import React from "react";
import Link from "next/link";
import { getActionRepository } from "@/app/actions/action-context";
import {
  PRACTICE_PROFILE_WINDOW_DAYS,
  computePracticeProfile,
  getPracticeProfileState,
  type PracticeProfile,
  type PracticeSkillScore,
  type SkillTrend,
} from "@/lib/domain/practice-profile";
import { formatDaysAgo } from "@/lib/domain/training-history";
import { ArrowRightIcon, ChevronDownIcon } from "@/components/ui/icons";
import { PracticeProfileDisclosure } from "@/components/players/practice-profile-disclosure";
import { HomePickleball } from "@/components/home/home-pickleball";

const trainingHref = (key: string) => `/training?category=${key}`;

const logLabel = (count: number) => `${count} ${count === 1 ? "log" : "logs"}`;

const TREND_META: Record<Exclude<SkillTrend, null>, { label: string; className: string }> = {
  pr: { label: "New PR", className: "text-black" },
  up: { label: "↑ Improving", className: "text-black" },
  steady: { label: "→ Steady", className: "text-neutral-600" },
  down: { label: "↓ Dipping", className: "text-neutral-600" },
};

// Hexagon geometry (SVG user units).
const W = 372; // wide enough that side labels like "THIRD SHOT" never clip
const H = 268;
const CX = W / 2;
const CY = 132;
const R = 88;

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
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full max-w-[372px] h-auto mx-auto" role="img" aria-label={`Practice balance: ${summary}.`}>
      {/* Outer ring = most-practiced skill; inner ring = half as often */}
      <path className="practice-profile-ring" d={ringPath(1)} pathLength={1} strokeDasharray="1" fill="var(--color-canvas)" stroke="var(--color-ink)" strokeWidth="2" />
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
            stroke={s.attempts === 0 ? "currentColor" : "var(--color-divider)"}
            strokeWidth="1.5"
            strokeDasharray={s.attempts === 0 ? "3 4" : undefined}
          />
        );
      })}

      {/* Neon green web connecting all 6 axes (unpracticed skills sit at 0) */}
      {practiced.length > 0 && (
        <polygon
          className="practice-profile-shape"
          style={{ transformOrigin: `${CX}px ${CY}px` }}
          points={webPoints.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ")}
          fill="var(--color-accent)"
          fillOpacity="0.55"
          stroke="var(--color-accent-hover)"
          strokeWidth="2.5"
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
            <text x={p.x} y={nameY + 15} textAnchor={anchor} fontSize="12" fontWeight="700" className={s.attempts === 0 ? "fill-neutral-400" : "fill-neutral-600"}>
              {s.attempts === 0 ? "0 logs" : logLabel(s.attempts)}
            </text>
          </a>
        );
      })}
    </svg>
  );
}

/**
 * The home screen's pickleball, dropping in beside the focus card's message once the card lands.
 */
function PracticeBall({ celebrate = false }: { readonly celebrate?: boolean }) {
  const ball = (
    <span className="practice-profile-ball-hop inline-flex" data-testid="practice-profile-ball">
      <span className="practice-profile-ball-roll inline-flex">
        <span className="practice-profile-ball-spin inline-flex">
          <HomePickleball playOnMount={false} />
        </span>
      </span>
    </span>
  );
  if (!celebrate) return ball;
  return (
    <span className="relative inline-flex" data-testid="practice-profile-ball-celebrate">
      <span className="practice-profile-ball-celebrate inline-flex">{ball}</span>
      <span aria-hidden="true" className="pointer-events-none absolute inset-0">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <span key={i} className="practice-profile-spark" style={{ "--spark-angle": `${i * 60 - 90}deg` } as React.CSSProperties} />
        ))}
      </span>
    </span>
  );
}

function FocusSuggestion({ profile }: { readonly profile: PracticeProfile }) {
  const unpracticed = profile.skills.find((s) => s.attempts === 0);
  const state = getPracticeProfileState(profile);

  let title: string;
  let detail: string;
  let href: string;
  let cta: string;

  if (state === "never") {
    title = "Start your practice profile";
    detail = "Log any drill to track your practice balance and personal trends.";
    href = "/training?tab=library";
    cta = "View Drills";
  } else if (state === "stale" || profile.practicedCount === 0) {
    title = `No drills in the last ${PRACTICE_PROFILE_WINDOW_DAYS} days`;
    detail = "Log a drill to refresh your balance.";
    href = "/training?tab=library";
    cta = "View Drills";
  } else if (unpracticed) {
    title = `Try ${unpracticed.label} next`;
    detail = `You haven't practiced ${unpracticed.label.toLowerCase()} in the last ${PRACTICE_PROFILE_WINDOW_DAYS} days.`;
    href = trainingHref(unpracticed.key);
    cta = `Practice ${unpracticed.label}`;
  } else if (
    profile.leastPracticed &&
    profile.mostPracticed &&
    profile.leastPracticed.attempts < profile.mostPracticed.attempts
  ) {
    title = `Balance it out: ${profile.leastPracticed.label}`;
    detail = `${logLabel(profile.leastPracticed.attempts)} vs ${logLabel(profile.mostPracticed.attempts)} for ${profile.mostPracticed.label} in the last ${PRACTICE_PROFILE_WINDOW_DAYS} days.`;
    href = trainingHref(profile.leastPracticed.key);
    cta = `Practice ${profile.leastPracticed.label}`;
  } else {
    return (
      <div
        data-testid="practice-focus"
        className="practice-profile-focus flex items-center justify-between gap-3 rounded-2xl border-2 border-black bg-white px-4 py-3"
      >
        <div className="min-w-0">
          <p className="text-base font-bold leading-tight text-black">Balanced practice!</p>
          <p className="text-xs font-bold text-neutral-800">Every skill got equal reps in the last {PRACTICE_PROFILE_WINDOW_DAYS} days.</p>
        </div>
        <PracticeBall celebrate />
      </div>
    );
  }

  return (
    <div
      data-testid="practice-focus"
      className="practice-profile-focus flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-black bg-white px-4 py-3"
    >
      <div className="min-w-0">
        <p className="text-base font-bold leading-tight text-black">{title}</p>
        <p className="text-xs font-bold text-neutral-800">{detail}</p>
      </div>
      <div className="flex items-center gap-2">
        <Link
          href={href}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border-2 border-black bg-white px-3 text-sm font-bold text-black shadow-[2px_2px_0px_0px_#000] active:translate-x-0.5 active:translate-y-0.5"
        >
          {cta}
          <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
        <PracticeBall />
      </div>
    </div>
  );
}

function SkillRow({ skill, index }: { readonly skill: PracticeSkillScore; readonly index: number }) {
  const barPercent = skill.attempts === 0 ? 0 : Math.max(5, Math.round(skill.balanceRatio * 100));
  const trendMeta = skill.trend ? TREND_META[skill.trend] : null;
  const detail =
    skill.attempts === 0
      ? `Not practiced in ${PRACTICE_PROFILE_WINDOW_DAYS} days`
      : `${skill.drillsTried} ${skill.drillsTried === 1 ? "drill" : "drills"}`;

  return (
    <li>
      <Link
        href={trainingHref(skill.key)}
        data-testid={`practice-skill-${skill.key}`}
        className="group flex items-center gap-3 rounded-xl px-2 py-2 -mx-2 hover:bg-neutral-100"
      >
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-sm font-black text-black">{skill.label}</span>
            <span className={`text-sm font-bold tabular-nums ${skill.attempts === 0 ? "text-neutral-600" : "text-black"}`}>
              {skill.attempts === 0 ? "—" : logLabel(skill.attempts)}
            </span>
          </div>
          <div className="mt-1 h-2 w-full overflow-hidden rounded-full border border-black bg-neutral-100">
            {skill.attempts > 0 && (
              <div
                className="practice-profile-bar h-full bg-accent"
                style={{ width: `${barPercent}%`, "--practice-i": index } as React.CSSProperties}
              />
            )}
          </div>
          <span className="mt-0.5 flex items-center gap-2 text-xs font-bold text-neutral-600">
            <span>{detail}</span>
            {trendMeta && (
              <>
                <span aria-hidden="true">·</span>
                <span className={trendMeta.className}>{trendMeta.label}</span>
              </>
            )}
          </span>
        </div>
        <ArrowRightIcon className="h-4 w-4 shrink-0 text-neutral-600 group-hover:text-black" />
      </Link>
    </li>
  );
}

function collapsedSummary(profile: PracticeProfile): string {
  const state = getPracticeProfileState(profile);
  if (state === "never") return "No drills logged yet";
  if (state === "stale" || profile.practicedCount === 0) {
    return `No drills in the last ${PRACTICE_PROFILE_WINDOW_DAYS} days`;
  }
  const practiced = `${profile.practicedCount} of ${profile.skills.length} skills practiced`;
  const unpracticed = profile.skills.find((s) => s.attempts === 0);
  if (unpracticed) return `${practiced} · Next: ${unpracticed.label}`;
  if (
    profile.leastPracticed &&
    profile.mostPracticed &&
    profile.leastPracticed.attempts < profile.mostPracticed.attempts
  ) {
    return `${practiced} · Least: ${profile.leastPracticed.label}`;
  }
  return `${practiced} · Balanced`;
}

/** Collapsible card (closed by default); load data with loadPracticeProfile. */
export function PracticeProfileCard({ profile }: { readonly profile: PracticeProfile }) {
  return (
    <PracticeProfileDisclosure
      data-testid="practice-profile"
      className="practice-profile group/practice rounded-2xl border-2 border-black bg-surface"
    >
      <summary data-testid="practice-profile-toggle" className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-3xl p-5 select-none [&::-webkit-details-marker]:hidden">
        <div className="min-w-0">
          <h2 className="font-subtitle text-sm sm:text-base font-extrabold leading-tight text-black">Practice Profile</h2>
          <p data-testid="practice-profile-summary" className="mt-0.5 truncate text-xs font-bold text-neutral-600">
            {collapsedSummary(profile)}
          </p>
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border-2 border-black bg-white">
          <ChevronDownIcon className="h-4 w-4 transition-transform group-open/practice:rotate-180" />
          <span className="sr-only">Show or hide practice profile</span>
        </span>
      </summary>

      <div className="practice-profile-body space-y-4 px-5 pb-5">
        <p className="text-xs font-bold text-neutral-600">
          Last {PRACTICE_PROFILE_WINDOW_DAYS} days of balance and trends.
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-8 items-start">
          <div className="space-y-4 lg:col-span-5">
            <SkillHexagon skills={profile.skills} />
            <FocusSuggestion profile={profile} />
          </div>

          <ul className="space-y-1 lg:col-span-7">
            {profile.skills.map((skill, index) => (
              <SkillRow key={skill.key} skill={skill} index={index} />
            ))}
          </ul>
        </div>

        <p className="text-xs font-bold text-neutral-600">
          {profile.daysSinceLastPractice === null
            ? "No drills logged yet."
            : `Last practiced ${formatDaysAgo(profile.daysSinceLastPractice)}.`}
        </p>
      </div>
    </PracticeProfileDisclosure>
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
