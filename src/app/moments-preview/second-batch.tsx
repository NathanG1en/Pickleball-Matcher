"use client";

import { useRef, useState } from "react";
import { RingingBell } from "@/components/moments/ringing-bell";
import { ChampionScene } from "@/components/moments/scenes";
import { useArrivals } from "@/components/moments/use-arrivals";
import { slideRows } from "@/components/moments/use-leaderboard-moves";
import { GroupLeaderboard } from "@/components/groups/group-leaderboard";
import { ScoreHistoryChart } from "@/components/players/score-history-chart";
import { WeatherPill } from "@/components/polls/weather-pill";
import { ResultsEntryView, type MatchScoreEntry } from "@/components/results/results-entry";
import { PlanProgress } from "@/components/training/plan-progress";
import { Button } from "@/components/ui/button";
import { RatingSlider } from "@/components/ui/rating-slider";
import type { PlayerRecord, PlayerSessionHistoryRecord } from "@/lib/domain/types";
import { Moment, useReplay } from "./gallery-parts";

const noop = () => {};

const match = (id: string, courtNumber: number, names: string[], done: boolean): MatchScoreEntry => ({
  id, courtNumber, version: 1,
  team1PlayerIds: names.slice(0, 2), team2PlayerIds: names.slice(2),
  team1Names: names.slice(0, 2), team2Names: names.slice(2),
  team1Score: done ? 11 : null, team2Score: done ? 7 : null,
  status: done ? "completed" : "pending",
});

function TapDemo() {
  const [run, replay] = useReplay("tap:tap-1");
  return (
    <Moment id="tap" title="Paddle tap" where="Your court card, once your game is scored" onReplay={replay}>
      <ResultsEntryView key={run} roundId="tap-demo" roundNumber={3} matches={[match("tap-1", 2, ["Riley", "Maya", "Theo", "Priya"], true)]} canManage={false} viewerPlayerId="Riley" />
    </Moment>
  );
}

function RoundDemo() {
  const [done, setDone] = useState(1);
  const courts = [["Sam", "Jo", "Lena", "Omar"], ["Riley", "Maya", "Theo", "Priya"], ["Kit", "Ana", "Ben", "Noor"]];
  return (
    <Moment id="round" title="Round done" where="Organizer's footer, one ball per court">
      <div className="round-demo rounded-2xl border-2 border-black bg-white p-1 [&_.session-fixed-action-bar]:static! [&_.results-entry-view>*:not(.session-fixed-action-bar)]:hidden">
        <ResultsEntryView roundId="round-demo" roundNumber={3} matches={courts.map((names, i) => match(`round-${i}`, i + 1, names, i < done))} onNextRound={noop} />
      </div>
      <Button size="sm" variant="secondary" onClick={() => setDone(n => (n === 3 ? 0 : n + 1))}>{done === 3 ? "Start over" : "Score a court"}</Button>
    </Moment>
  );
}

const PLAYERS = [["ana", "Ana", 1290], ["ben", "Ben", 1240], ["kit", "Kit", 1190], ["maya", "Maya", 1150], ["omar", "Omar", 1100]].map(
  ([id, name, rating]) => ({ id, name, rating, ratedGamesPlayed: 12, accountId: null, active: true }) as unknown as PlayerRecord,
);

function LeaderboardDemo() {
  const ref = useRef<HTMLDivElement>(null);
  return (
    <Moment id="leaderboard" title="Who moved" where="Group leaderboard, if it changed since you last looked"
      onReplay={() => ref.current && slideRows(ref.current.querySelector("ul")!, ["ben", "ana", "maya", "omar", "kit"])}>
      <div ref={ref}><GroupLeaderboard groupId="gallery-demo" players={PLAYERS} organizers={[]} /></div>
    </Moment>
  );
}

function ArrivalsDemo() {
  const names = ["Riley", "Maya", "Theo", "Priya", "Sam", "Jo", "Lena", "Omar"];
  const [count, setCount] = useState(3);
  const ref = useRef<HTMLDivElement>(null);
  useArrivals(ref, count);
  return (
    <Moment id="arrivals" title="Checking in" where="Open Play, as each player arrives">
      <div ref={ref} className="flex min-h-28 flex-wrap content-start gap-2 rounded-2xl border-2 border-black bg-surface p-4">
        {names.slice(0, count).map(name => (
          <span key={name} data-chip={name} className="inline-flex h-8 items-center rounded-full border-2 border-black bg-white px-3 text-sm font-black text-black">{name}</span>
        ))}
      </div>
      <Button size="sm" variant="secondary" onClick={() => setCount(n => (n === names.length ? 3 : n + 1))}>{count === names.length ? "Start over" : "Player checks in"}</Button>
    </Moment>
  );
}

const HISTORY = [1080, 1104, 1092, 1131, 1125, 1160, 1188].map((rating, i) => ({
  sessionId: `s${i}`, groupId: "g", groupName: "Tuesday Dinks", rating, delta: 0, startedAt: new Date(Date.UTC(2026, 9, 6 + i * 7, 18)).toISOString(),
})) as unknown as PlayerSessionHistoryRecord[];

function RatingDemo() {
  const [run, replay] = useReplay("rating-ball");
  return (
    <Moment id="rating" title="Rating roll" where="Profile chart, the first time you see it" onReplay={replay}>
      <ScoreHistoryChart key={run} history={HISTORY} />
    </Moment>
  );
}

function ChampionDemo() {
  const [run, replay] = useReplay("champion:demo");
  return (
    <Moment id="champion" title="Champion's path" where="Tournament page, once the final is scored" onReplay={replay}>
      <div className="space-y-2 rounded-3xl border-[3px] border-black bg-accent p-6 text-center">
        <ChampionScene key={run} onceKey="champion:demo" />
        <p className="font-display text-2xl font-black uppercase">Open Champion</p>
      </div>
    </Moment>
  );
}

function WindDemo() {
  const [run, replay] = useReplay();
  return (
    <Moment id="wind" title="Wind check" where="Weather on court polls: calm, breezy, windy" onReplay={replay}>
      <div key={run} className="flex flex-col items-start gap-2 rounded-2xl border-2 border-black bg-white p-4">
        {[3, 10, 19].map(windMph => (
          <WeatherPill key={windMph} forecast={{ condition: "clear", tempF: 68, precipProbability: 5, windMph } as Parameters<typeof WeatherPill>[0]["forecast"]} />
        ))}
      </div>
    </Moment>
  );
}

function TrainingDemo() {
  const [completed, setCompleted] = useState(1);
  return (
    <Moment id="training" title="Drill roll" where="Weekly training plan, as you log drills">
      <div className="rounded-2xl border-2 border-black bg-white p-4"><PlanProgress completed={completed} total={5} /></div>
      <Button size="sm" variant="secondary" onClick={() => setCompleted(n => (n === 5 ? 0 : n + 1))}>{completed === 5 ? "Start over" : "Log a drill"}</Button>
    </Moment>
  );
}

function SliderDemo() {
  const [value, setValue] = useState(3);
  return (
    <Moment id="slider" title="Rolling rating" where="Sign-up and Add Guest. Drag the ball.">
      <div className="rounded-2xl border-2 border-black bg-white p-4"><RatingSlider variant="compact" value={value} onChange={setValue} dataTestId="demo-slider" /></div>
    </Moment>
  );
}

function BellDemo() {
  const [on, setOn] = useState(false);
  return (
    <Moment id="bell" title="Bell rings" where="Turning push notifications on">
      <div className="flex items-center gap-3 rounded-2xl border-2 border-black bg-white p-4">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl border-2 border-black ${on ? "bg-accent text-black" : "bg-neutral-200 text-neutral-600"}`}>
          <RingingBell enabled={on} ready />
        </span>
        <span className="font-display text-lg font-black uppercase">Push Notifications</span>
      </div>
      <Button size="sm" variant="secondary" onClick={() => setOn(v => !v)}>{on ? "Turn off" : "Turn on"}</Button>
    </Moment>
  );
}

export function SecondBatch() {
  return (
    <>
      <h2 className="pt-6 font-display text-3xl font-black uppercase leading-none">Second batch</h2>
      <TapDemo />
      <LeaderboardDemo />
      <RoundDemo />
      <RatingDemo />
      <ArrivalsDemo />
      <ChampionDemo />
      <WindDemo />
      <TrainingDemo />
      <SliderDemo />
      <BellDemo />
    </>
  );
}
