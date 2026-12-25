"use client";

import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CourtFill } from "@/components/moments/court-fill";
import { KeepUp } from "@/components/moments/keep-up";
import { playPock } from "@/components/moments/pock";
import { NetScene, OutScene, PaddleRackScene } from "@/components/moments/scenes";
import { dealChips } from "@/components/moments/use-deal-lineup";
import { ResultsEntryView, type MatchScoreEntry, type ScoreDrafts } from "@/components/results/results-entry";
import { CurrentRoundView } from "@/components/rounds/current-round";
import { WaitingForRoundCard } from "@/components/sessions/live/waiting-for-round-card";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { getFirstServingTeam } from "@/lib/rounds/first-serve";

const emptySubscribe = () => () => {};
const noop = () => {};

const NAMES: Record<string, string> = {
  you: "Riley", maya: "Maya", theo: "Theo", priya: "Priya", sam: "Sam", jo: "Jo", lena: "Lena", omar: "Omar", kit: "Kit",
};

/** A match id whose coin toss gives the wanted team the first serve. */
function matchIdFor(prefix: string, team: 1 | 2) {
  let n = 0;
  while (getFirstServingTeam(`${prefix}-${n}`) !== team) n++;
  return `${prefix}-${n}`;
}

function match(id: string, courtNumber: number, team1: string[], team2: string[], scores: [number, number] | null = null): MatchScoreEntry {
  return {
    id, courtNumber, version: 1,
    team1PlayerIds: team1, team2PlayerIds: team2,
    team1Names: team1.map(p => NAMES[p]), team2Names: team2.map(p => NAMES[p]),
    team1Score: scores?.[0] ?? null, team2Score: scores?.[1] ?? null,
    status: scores ? "completed" : "pending",
  };
}

const YOU_SERVE = match(matchIdFor("you", 1), 2, ["you", "maya"], ["theo", "priya"]);
const THEY_SERVE = match(matchIdFor("they", 2), 2, ["you", "maya"], ["theo", "priya"]);
const OTHER = match("other-1", 1, ["sam", "jo"], ["lena", "omar"]);
const COURTS = [
  { courtNumber: 1, team1: ["you", "maya"], team2: ["theo", "priya"] },
  { courtNumber: 2, team1: ["sam", "jo"], team2: ["lena", "omar"] },
];

function Moment({ id, title, where, onReplay, children }: { id: string; title: string; where: string; onReplay?: () => void; children: ReactNode }) {
  return (
    <section id={id} data-testid={`gallery-${id}`} className="space-y-3 border-t-2 border-black pt-4">
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="font-display text-2xl font-black uppercase leading-none text-black">{title}</h2>
          <p className="mt-1 text-sm font-semibold text-neutral-600">{where}</p>
        </div>
        {onReplay && <Button size="sm" variant="secondary" onClick={onReplay}>Replay</Button>}
      </div>
      {children}
    </section>
  );
}

/** Remounts its children, so once-only moments can be watched again. */
function useReplay(...onceKeys: string[]) {
  const [run, setRun] = useState(0);
  return [run, () => {
    onceKeys.forEach(key => window.sessionStorage.removeItem(`pickleball:moment:${key}`));
    setRun(n => n + 1);
  }] as const;
}

function ServeDemo() {
  const [weServe, setWeServe] = useState(true);
  const current = weServe ? YOU_SERVE : THEY_SERVE;
  const [run, replay] = useReplay(`serve:${YOU_SERVE.id}`, `serve:${THEY_SERVE.id}`);
  return (
    <Moment id="serve" title="First serve" where="Live session, player's own court card" onReplay={replay}>
      <ResultsEntryView key={`${run}-${weServe}`} roundId="serve-demo" roundNumber={3} matches={[current]} canManage={false} viewerPlayerId="you" />
      <Button size="sm" variant="ghost" onClick={() => { replay(); setWeServe(v => !v); }}>
        {weServe ? "Show opponents serving" : "Show your team serving"}
      </Button>
    </Moment>
  );
}

function BenchDemo() {
  const [run, replay] = useReplay("bench:bench-demo");
  return (
    <Moment id="bench" title="On the bench" where="Live session, when you sit out" onReplay={replay}>
      <ResultsEntryView key={run} roundId="bench-demo" roundNumber={3} matches={[OTHER]} canManage={false} viewerPlayerId="kit" sittingPlayerIds={["kit"]} sittingNames={["Kit"]} />
    </Moment>
  );
}

function RallyDemo() {
  const [run, replay] = useReplay();
  return (
    <Moment id="rally" title="Dink rally" where="Live session, players waiting for a round" onReplay={replay}>
      <WaitingForRoundCard key={run} canManage={false} nextRoundNumber={4} isPending={false} isGeneratingRound={false} onGenerate={noop} onAddGame={noop} />
    </Moment>
  );
}

function FlipDemo() {
  const scores: [number, number][] = [[11, 7], [11, 9], [8, 11]];
  const [index, setIndex] = useState(-1);
  const live = match("flip-1", 1, ["sam", "jo"], ["lena", "omar"], index < 0 ? null : scores[index % scores.length]);
  return (
    <Moment id="flip" title="Flip scoreboard" where="Live session, when a score arrives for players">
      <ResultsEntryView roundId="flip-demo" roundNumber={3} matches={[live]} canManage={false} />
      <Button size="sm" variant="secondary" onClick={() => setIndex(i => i + 1)}>
        {index < 0 ? "Organizer saves a score" : "Organizer corrects it"}
      </Button>
    </Moment>
  );
}

function CrownDemo() {
  const [drafts, setDrafts] = useState<ScoreDrafts>({});
  const current = match("crown-1", 1, ["sam", "jo"], ["lena", "omar"]);
  return (
    <Moment id="crown" title="Crown drop" where="Organizer taps Win on a court" onReplay={() => setDrafts({})}>
      <ResultsEntryView
        roundId="crown-demo" roundNumber={3} matches={[current]} scoreDrafts={drafts}
        onScoreChange={(id, team, value) => setDrafts(all => ({ ...all, [id]: { ...(all[id] ?? { team1: "", team2: "" }), [team]: value } }))}
      />
    </Moment>
  );
}

function DealDemo() {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <Moment id="deal" title="Deal the lineup" where="New round proposal, the first time it appears" onReplay={() => ref.current && dealChips(ref.current)}>
      <div ref={ref}>
        <CurrentRoundView
          round={{ id: "deal-demo", roundNumber: 4, status: "proposed", seed: 1 }}
          courts={COURTS} sittingPlayerIds={["kit"]} playerNames={NAMES} canManage={false}
        />
      </div>
    </Moment>
  );
}

function FillDemo() {
  const [count, setCount] = useState(3);
  return (
    <Moment id="fill" title="Fill the court" where="Court polls, under each court option">
      <div className="rounded-2xl border-2 border-black bg-white p-4">
        <p className="font-display text-xl font-black uppercase leading-tight text-black">Riverside Courts</p>
        <CourtFill count={count} className="mt-2 min-h-7" />
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={() => setCount(n => Math.min(12, n + 1))}>Player joins</Button>
        <Button size="sm" variant="ghost" onClick={() => setCount(n => Math.max(1, n - 1))}>Player leaves</Button>
      </div>
    </Moment>
  );
}

function StatusDemo({ id, title, where, heading, description, scene }: { id: string; title: string; where: string; heading: string; description: string; scene: ReactNode }) {
  const [run, replay] = useReplay();
  return (
    <Moment id={id} title={title} where={where} onReplay={replay}>
      <EmptyState key={run} icon={scene} title={heading} titleAs="h3" description={description} />
    </Moment>
  );
}

function KeepUpDemo() {
  const [sound, setSound] = useState(false);
  return (
    <Moment id="keepup" title="Keep it up" where="Not in the app yet. Could replace the rally while waiting.">
      <div className="rounded-2xl border-2 border-black bg-white p-4"><KeepUp sound={sound} /></div>
      <Button size="sm" variant="secondary" aria-pressed={sound} onClick={() => { if (!sound) playPock(); setSound(v => !v); }}>
        {sound ? "Sound on" : "Sound off"}
      </Button>
    </Moment>
  );
}

export function MomentsGallery() {
  const hydrated = useSyncExternalStore(emptySubscribe, () => true, () => false);
  return (
    <main data-hydrated={hydrated ? "true" : undefined} className="mx-auto w-full max-w-xl space-y-8 px-4 py-8 text-black">
      <h1 className="font-display text-4xl font-black uppercase leading-none">Court moments</h1>
      <ServeDemo />
      <BenchDemo />
      <RallyDemo />
      <FlipDemo />
      <CrownDemo />
      <DealDemo />
      <FillDemo />
      <StatusDemo id="out" title="Out ball" where="Page not found" heading="Page not found" description="This page doesn't exist, or the link is out of date." scene={<OutScene />} />
      <StatusDemo id="net" title="Into the net" where="Something went wrong" heading="Something went wrong" description="This page couldn't load. Try again, or head back home." scene={<NetScene />} />
      <StatusDemo id="rack" title="Open slot" where="Groups, before you join one" heading="No groups joined yet" description="You haven't joined or hosted any groups yet." scene={<PaddleRackScene />} />
      <KeepUpDemo />
    </main>
  );
}
