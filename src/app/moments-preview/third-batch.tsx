"use client";

import { useState, type ReactNode } from "react";
import { NewBest } from "@/components/moments/new-best";
import { EmptyCourtScene, LostBallScene, PaddleRackScene, RaisedPaddlesScene } from "@/components/moments/scenes";
import { StreakBall } from "@/components/moments/streak-ball";
import { SessionHighlights } from "@/components/sessions/session-highlights";
import { CourtSizeRows } from "@/components/sessions/session-summary-parts";
import { MedalRays, PickleballMedal } from "@/components/training/pickleball-medal";
import { ActivityCalendar } from "@/components/ui/activity-calendar";
import { Button } from "@/components/ui/button";
import type { GameGroup, PlayerRecord } from "@/lib/domain/types";
import { Moment, useReplay } from "./gallery-parts";

const NAMES = ["Riley", "Maya", "Theo", "Priya", "Sam", "Jo"];
const PLAYERS = NAMES.map(name => ({ id: name, name, active: true }) as unknown as PlayerRecord);

// Riley wins every game with a different partner each time, so one player leads both cards.
const GAMES: [string[], string[], number, number][] = [
  [["Riley", "Maya"], ["Theo", "Priya"], 11, 6],
  [["Riley", "Theo"], ["Sam", "Jo"], 11, 4],
  [["Riley", "Priya"], ["Maya", "Jo"], 15, 13],
  [["Riley", "Sam"], ["Theo", "Maya"], 11, 8],
  [["Riley", "Jo"], ["Priya", "Sam"], 11, 5],
];
const ROUNDS = GAMES.map(([team1, team2, team1Score, team2Score], index) => ({
  round: { status: "completed", roundNumber: index + 1 },
  matches: [{ id: `game-${index}`, courtNumber: 1, status: "completed", team1Score, team2Score }],
  matchPlayers: [...team1.map(playerId => ({ matchId: `game-${index}`, playerId, team: 1 })), ...team2.map(playerId => ({ matchId: `game-${index}`, playerId, team: 2 }))],
})) as unknown as GameGroup[];

function HighlightsDemo() {
  const [run, replay] = useReplay();
  return (
    <Moment id="highlights" title="Highlight reel" where="Finished session: closest game, most wins, most partners" onReplay={replay}>
      <SessionHighlights key={run} rounds={ROUNDS} players={PLAYERS} />
    </Moment>
  );
}

function SizesDemo() {
  const [courts, setCourts] = useState(2);
  const [sizes, setSizes] = useState([4, 4, 4]);
  return (
    <Moment id="sizes" title="Court sizes" where="Session setup, beside each court">
      <div className="rounded-2xl border-2 border-black bg-white px-4">
        <CourtSizeRows courtPlayerCounts={sizes} courts={courts} onChange={(index, size) => setSizes(all => all.map((value, i) => (i === index ? size : value)))} />
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="secondary" onClick={() => setCourts(n => (n === 3 ? 1 : n + 1))}>{courts === 3 ? "Start over" : "Add a court"}</Button>
        <Button size="sm" variant="secondary" onClick={() => setSizes(([first, ...rest]) => [first === 2 ? 4 : first - 1, ...rest])}>Change court 1</Button>
      </div>
    </Moment>
  );
}

function JoinDemo() {
  const [joining, setJoining] = useState(false);
  return (
    <Moment id="join" title="Paddle in the rack" where="Joining a group: yours takes the open slot">
      <Card title="Tuesday Dinks"><PaddleRackScene joining={joining} /></Card>
      <Button size="sm" variant="secondary" onClick={() => setJoining(value => !value)}>{joining ? "Start over" : "Join group"}</Button>
    </Moment>
  );
}

function BestDemo() {
  const [run, replay] = useReplay();
  return (
    <Moment id="best" title="Medal drop" where="Drill page, when you have a new personal best"
      onReplay={() => {
        window.localStorage.removeItem("pickleball:best:gallery-demo");
        replay();
      }}>
      <div className="flex flex-col items-center rounded-2xl border-2 border-black bg-surface p-4">
        <NewBest
          key={run}
          drillId="gallery-demo"
          resultId="gallery-result"
          className="relative flex h-[120px] w-[240px] items-center justify-center"
          rays={<MedalRays className="h-full w-full" />}
          medal={<PickleballMedal rank={1} size={96} />}
        />
        <span className="mt-2 font-display text-[40px] font-black leading-none">42</span>
      </div>
    </Moment>
  );
}

function StreakDemo() {
  const [run, replay] = useReplay("streak:4");
  return (
    <Moment id="streak" title="Streak hops" where="Training calendar: one hop per week" onReplay={replay}>
      <div className="rounded-xl border-2 border-black bg-white p-3 text-center">
        <span className="flex items-center justify-center gap-1 font-display text-3xl font-black leading-none">
          4 <span className="text-xs font-normal text-neutral-600">weeks</span> <StreakBall key={run} weeks={4} />
        </span>
        <span className="mt-1 block text-[11px] font-medium text-neutral-600">Current Streak</span>
      </div>
    </Moment>
  );
}

const DAYS = [1, 3, 3, 6, 8, 8, 8, 10, 13, 15, 15, 17, 20, 22, 24, 24, 24, 24, 24, 24, 27].map(day => new Date(2026, 9, day, 18));
const sameDate = (date: Date) => date;

function CalendarDemo() {
  const [run, replay] = useReplay();
  return (
    <Moment id="calendar" title="Month drops in" where="Session history calendars, each time a month opens" onReplay={replay}>
      <div className="rounded-2xl border-2 border-black bg-white p-4">
        <ActivityCalendar key={run} items={DAYS} getItemDate={sameDate} dataTestId="calendar-demo" renderDayItems={items => <p className="text-sm font-semibold">{items.length === 1 ? "1 game" : `${items.length} games`}</p>} />
      </div>
    </Moment>
  );
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-black bg-surface p-6 text-center">
      {children}
      <p className="font-display text-lg font-black uppercase">{title}</p>
    </div>
  );
}

export function ThirdBatch() {
  return (
    <>
      <h2 className="font-display text-3xl font-black uppercase leading-none">Third batch</h2>
      <HighlightsDemo />
      <SizesDemo />
      <JoinDemo />
      <BestDemo />
      <CalendarDemo />
      <StreakDemo />
      <Moment id="empty" title="Empty court" where="Group page, no session yet. Tap to replay.">
        <Card title="No Active Session"><EmptyCourtScene /></Card>
      </Moment>
      <Moment id="lost" title="Lost ball" where="Group or player search with no match. Tap to replay.">
        <Card title="No players match that search"><LostBallScene /></Card>
      </Moment>
      <Moment id="raise" title="Raise your paddle" where="Polls tab, no polls yet. Tap to replay.">
        <Card title="No polls yet"><RaisedPaddlesScene /></Card>
      </Moment>
    </>
  );
}
