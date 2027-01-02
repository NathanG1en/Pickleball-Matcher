"use client";

import { useRef, useState } from "react";
import { ChampionScene } from "@/components/moments/scenes";
import { useArrivals } from "@/components/moments/use-arrivals";
import { slideRows } from "@/components/moments/use-leaderboard-moves";
import { GroupLeaderboard } from "@/components/groups/group-leaderboard";
import { ResultsEntryView, type MatchScoreEntry } from "@/components/results/results-entry";
import { SessionHighlights } from "@/components/sessions/session-highlights";
import { Button } from "@/components/ui/button";
import type { GameGroup, PlayerRecord } from "@/lib/domain/types";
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

const NAMES = ["Riley", "Maya", "Theo", "Priya", "Sam", "Jo"];
const REEL_PLAYERS = NAMES.map(name => ({ id: name, name, active: true }) as unknown as PlayerRecord);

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

function NetCordDemo() {
  const [run, replay] = useReplay();
  return (
    <Moment id="cord" title="Net cord" where="Finished session, on the Nail-Biter highlight" onReplay={replay}>
      <SessionHighlights key={run} rounds={ROUNDS} players={REEL_PLAYERS} />
    </Moment>
  );
}

export function MoreMoments() {
  return (
    <>
      <TapDemo />
      <LeaderboardDemo />
      <RoundDemo />
      <ArrivalsDemo />
      <ChampionDemo />
      <NetCordDemo />
    </>
  );
}
