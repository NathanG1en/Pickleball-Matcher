import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

import type { RecapPageData } from "@relly/core/recap/pages";
import { colors } from "@relly/design-tokens";
import { PlayerAvatar, RellyText } from "@/components/ui";
import { parseScorePair } from "@/lib/recap/score-pair";
import { CourtCalendar, DrawnLine, NetClip, PlotArmorShield, RatingChart, RecapRally } from "./recap-graphics";
import { MonthBars } from "./recap-month-bars";
import { Reveal, type EntranceName } from "./recap-motion";
import { PartnerChapter } from "./recap-partner-chapter";
import {
  DashedRule,
  DisplayText,
  Feature,
  MeterBar,
  MonoText,
  Panel,
  Poster,
  SplitBar,
  StatBoxes,
  StatStrip,
  usePosterSizes,
  type SplitSide,
} from "./recap-poster";
import { RECAP_COLORS } from "./recap-theme";
import { WrapChapter } from "./recap-wrap-chapter";

export type ChapterPage<K extends RecapPageData["kind"]> = Extract<RecapPageData, { kind: K }>;
export interface ChapterProps<K extends RecapPageData["kind"]> {
  readonly page: ChapterPage<K>;
  readonly pageNumber: number;
}

/** A small label, used above or below a panel's main line. */
function Label({ children, size = 10 }: { readonly children: ReactNode; readonly size?: number }) {
  return <MonoText size={size} style={styles.label}>{children}</MonoText>;
}

/** The main callout in poster-size type. */
function FeatureText({ children }: { readonly children: ReactNode }) {
  const { feature } = usePosterSizes();
  return <DisplayText size={feature} leading={0.95} style={styles.center}>{children}</DisplayText>;
}

function Callout({ name, tilted = false, children }: { readonly name: EntranceName; readonly tilted?: boolean; readonly children: ReactNode }) {
  return (
    <Reveal name={name}>
      <Feature style={tilted ? styles.tilted : undefined}>{children}</Feature>
    </Reveal>
  );
}

function Split({ left, right }: { readonly left: SplitSide; readonly right: SplitSide }) {
  return <Reveal name="rise-3"><SplitBar left={left} right={right} /></Reveal>;
}

function Meter({ label, percent, midpoint = false }: { readonly label: string; readonly percent: number; readonly midpoint?: boolean }) {
  return <Reveal name="rise-3"><MeterBar label={label} percent={percent} showMidpoint={midpoint} /></Reveal>;
}

function YearIntro({ page, pageNumber }: ChapterProps<"year-intro">) {
  const sizes = usePosterSizes();
  return (
    <Poster {...page} pageNumber={pageNumber} bodyTop={20}>
      {page.hasMatches ? (
        <>
          <RecapRally width={280} height={80} />
          <Reveal name="rise-1" style={styles.total}>
            <DisplayText size={sizes.number} leading={0.85}>{page.totalMatches}</DisplayText>
            <DisplayText size={sizes.seasonLabel} leading={0.95} style={styles.upper}>
              {page.totalMatches === 1 ? "Match\nPlayed" : "Matches\nPlayed"}
            </DisplayText>
          </Reveal>
          <Reveal name="rise-2">
            <StatStrip
              labelSize={11}
              stats={[
                { value: page.wins, label: "Wins", enter: "score-left" },
                { value: page.losses, label: "Losses", enter: "score-right" },
                { value: `${page.winRatePercent}%`, label: "Win Rate" },
              ]}
            />
          </Reveal>
          {page.ratingDeltaDupr ? (
            <Reveal name="rise-3"><Label size={12}>{`Rating shift: ${page.ratingDeltaDupr} DUPR`}</Label></Reveal>
          ) : null}
        </>
      ) : (
        <Reveal name="rise-1" style={styles.openCourt}>
          <DisplayText size={20} style={styles.upper}>Court is open</DisplayText>
          <RellyText variant="bold" style={styles.openCourtText}>
            Join a session and record matches to unlock your full season story.
          </RellyText>
        </Reveal>
      )}
    </Poster>
  );
}

function Regular({ page, pageNumber }: ChapterProps<"regular">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Reveal name="rise-1"><MonthBars months={page.monthlyCounts} /></Reveal>
      <Reveal name="rise-2">
        <StatBoxes
          size={20}
          gap={8}
          stats={[
            { value: page.activeWeeks, label: "Active Wks" },
            { value: page.avgMatchesPerWeek, label: "Matches / Wk" },
            { value: page.uniquePartners, label: "Partners" },
          ]}
        />
      </Reveal>
    </Poster>
  );
}

function Personality({ page, pageNumber }: ChapterProps<"personality">) {
  const sizes = usePosterSizes();
  return (
    <Poster kind={page.kind} headline="Your Pickleball Personality" pageNumber={pageNumber}>
      <Reveal name="stamp" style={styles.selfCenter}>
        <Panel style={styles.personality}>
          <DisplayText size={sizes.personality} leading={0.92} style={[styles.center, styles.upper]}>{page.archetype}</DisplayText>
          <RellyText variant="extrabold" style={styles.personalityLine}>{page.headline}</RellyText>
        </Panel>
      </Reveal>
      <Reveal name="rise-2"><RellyText variant="bold" style={styles.description}>{page.description}</RellyText></Reveal>
      {page.traits.length > 0 ? (
        <Reveal name="rise-3" style={styles.traits}>
          {page.traits.map((trait) => (
            <View key={trait} style={styles.trait}><MonoText size={11}>{trait}</MonoText></View>
          ))}
        </Reveal>
      ) : null}
    </Poster>
  );
}

function WinningNumbers({ page, pageNumber }: ChapterProps<"winning-numbers">) {
  const win = page.mostDominantWin;
  const scores = win ? parseScorePair(win.scoreLine) : null;
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Reveal name="rise-1">
        <StatBoxes
          size={30}
          stats={[
            { value: page.longestWinStreak, label: "Best Win Streak", note: page.streakDateRange },
            { value: page.avgPointDiff > 0 ? `+${page.avgPointDiff}` : page.avgPointDiff, label: "Avg Point Diff" },
          ]}
        />
      </Reveal>
      {win ? (
        <Reveal name="rise-2">
          <Feature style={styles.heavyRules}>
            <Label>Most Dominant Win</Label>
            <FeatureText>{win.scoreLine}</FeatureText>
            <RellyText variant="extrabold" style={[styles.small, styles.topGap]}>{win.matchupLabel}</RellyText>
            <RellyText variant="bold" style={styles.groupName}>in {win.groupName}</RellyText>
          </Feature>
        </Reveal>
      ) : null}
      {scores ? (
        <Split
          left={{ label: "You", value: Math.max(...scores), color: colors.ink }}
          right={{ label: "Opp", value: Math.min(...scores), color: colors.surface }}
        />
      ) : (
        <Meter label="Season Win Rate" percent={page.winRatePercent} midpoint />
      )}
    </Poster>
  );
}

function Nemesis({ page, pageNumber }: ChapterProps<"nemesis">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Panel style={styles.versus}>
        <Reveal name="vs-left" style={styles.versusSide}>
          <View style={styles.youCircle}><DisplayText size={18}>YOU</DisplayText></View>
          <DisplayText size={30}>{page.winsAgainst}</DisplayText>
        </Reveal>
        <Reveal name="rise-1" style={styles.versusSide}>
          <View style={styles.versusPill}><MonoText size={12} style={styles.versusPillText}>VS</MonoText></View>
          <MonoText size={12} style={styles.soft}>{`${page.matchesAgainst} matches`}</MonoText>
        </Reveal>
        <Reveal name="vs-right" style={styles.versusSide}>
          <PlayerAvatar name={page.opponentName} color={page.avatarColor} avatarIcon={page.avatarIcon} size={48} />
          <DisplayText size={30}>{page.lossesAgainst}</DisplayText>
        </Reveal>
      </Panel>
      <Reveal name="rise-2">
        <SplitBar
          left={{ label: "You", value: page.winsAgainst, color: colors.accent }}
          right={{ label: page.opponentName, value: page.lossesAgainst, color: colors.ink }}
        />
      </Reveal>
      <Reveal name="rise-2"><DisplayText size={20} leading={1.4} style={styles.center}>{page.opponentName}</DisplayText></Reveal>
    </Poster>
  );
}

function GiantSlayer({ page, pageNumber }: ChapterProps<"giant-slayer">) {
  const side = (label: string, squad: string, rating: string) => (
    <View style={styles.squad}>
      <View style={styles.flex}>
        <MonoText size={10} style={[styles.upper, styles.soft]}>{label}</MonoText>
        <RellyText variant="extrabold" numberOfLines={1} style={styles.small}>{squad}</RellyText>
      </View>
      <MonoText size={14}>{`${rating} DUPR`}</MonoText>
    </View>
  );
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Reveal name="rise-1">
        <Panel>
          <Reveal name="drop-short">{side("Your Squad", page.playerSquadLabel, page.playerDupr)}</Reveal>
          <View style={styles.squadRule}><DashedRule opacity={0.25} /></View>
          <Reveal name="drop-tall">{side("Opponents", page.opponentSquadLabel, page.opponentDupr)}</Reveal>
        </Panel>
      </Reveal>
      <Reveal name="rise-2">
        <StatStrip stats={[{ value: page.gapDupr, label: "Rating Gap" }, { value: page.scoreLine, label: "Final" }]} />
      </Reveal>
    </Poster>
  );
}

function ratingStats(page: { readonly startDupr: string; readonly peakDupr: string; readonly endDupr: string }) {
  return [
    { value: page.startDupr, label: "Start" },
    { value: page.peakDupr, label: "Peak" },
    { value: page.endDupr, label: "Finish" },
  ];
}

function RatingJourney({ page, pageNumber }: ChapterProps<"rating-journey">) {
  return (
    <Poster kind={page.kind} headline="Your Rating Journey" caption={page.arcTitle} subtitle={page.subtitle} pageNumber={pageNumber}>
      <Reveal name="rise-1"><RatingChart points={page.points} /></Reveal>
      <Reveal name="rise-2"><StatStrip size={20} stats={ratingStats(page)} /></Reveal>
    </Poster>
  );
}

function GlowUp({ page, pageNumber }: ChapterProps<"glow-up">) {
  return (
    <Poster {...page} caption={`The Glow-Up · ${page.netDeltaDupr}`} pageNumber={pageNumber}>
      <Reveal name="rise-1"><RatingChart points={page.points} mode="glow-up" /></Reveal>
      <Reveal name="rise-2"><StatStrip size={20} stats={ratingStats(page)} /></Reveal>
    </Poster>
  );
}

function ComebackArc({ page, pageNumber }: ChapterProps<"comeback-arc">) {
  return (
    <Poster {...page} caption="The Comeback Arc" pageNumber={pageNumber}>
      <Reveal name="rise-1"><RatingChart points={page.points} mode="comeback" /></Reveal>
      <Reveal name="rise-2">
        <StatStrip
          size={20}
          stats={[{ value: page.startDupr, label: "Start" }, { value: page.endDupr, label: `Finish (${page.deltaDupr})` }]}
        />
      </Reveal>
    </Poster>
  );
}

function GroupIdentity({ page, pageNumber }: ChapterProps<"group-identity">) {
  return (
    <Poster kind={page.kind} headline="Your Group Identity" subtitle={page.subtitle} pageNumber={pageNumber}>
      <Reveal name="rise-1">
        <Panel style={styles.centered}>
          <Reveal name="piece-tl"><DisplayText size={24} leading={1.25} style={styles.center}>{page.topGroupName}</DisplayText></Reveal>
          <Reveal name="piece-b" style={styles.milestone}><Label size={12}>{page.milestone}</Label></Reveal>
        </Panel>
      </Reveal>
      <Reveal name="rise-2">
        <StatBoxes stats={[{ value: page.topGroupMatches, label: "Matches Here" }, { value: `${page.topGroupWinRate}%`, label: "Group Win Rate" }]} />
      </Reveal>
      <Meter label="Group Win Rate" percent={page.topGroupWinRate} midpoint />
    </Poster>
  );
}

function ItsComplicated({ page, pageNumber }: ChapterProps<"its-complicated">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Callout name="rise-1">
        <Reveal name="tangle-left"><FeatureText>{page.partnerName}</FeatureText></Reveal>
        <Reveal name="tangle-right" style={styles.labelGap}><Label size={12}>{`${page.sharePercent}% of all matches`}</Label></Reveal>
      </Callout>
      <Reveal name="rise-2">
        <StatBoxes stats={[{ value: page.gamesTogether, label: "Games Together" }, { value: `${page.winRatePercent}%`, label: "Win Rate" }]} />
      </Reveal>
      <Meter label="Share of Your Matches" percent={page.sharePercent} />
    </Poster>
  );
}

function UnfinishedBusiness({ page, pageNumber }: ChapterProps<"unfinished-business">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Callout name="rise-1">
        <Label>Still Undefeated Against You</Label>
        <FeatureText>{page.opponentName}</FeatureText>
        <View style={styles.underline}><DrawnLine shape="dashed" /></View>
      </Callout>
      <Reveal name="rise-2">
        <StatBoxes stats={[{ value: page.attempts, label: "Attempts" }, { value: page.closestScoreLine, label: "Closest Match" }]} />
      </Reveal>
    </Poster>
  );
}

function RevengeTour({ page, pageNumber }: ChapterProps<"revenge-tour">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Reveal name="route-step-1">
        <Panel style={styles.centered}>
          <DisplayText size={36}>{page.revengeWinsCount}</DisplayText>
          <Label size={12}>{page.revengeWinsCount === 1 ? "Revenge Win" : "Revenge Wins"}</Label>
          <RellyText style={styles.explainer}>
            Rematch wins over opponents who beat you earlier in the season.
          </RellyText>
        </Panel>
      </Reveal>
      <Reveal name="route-step-2">
        <Panel style={styles.centered}>
          <Label>Sweetest Rematch</Label>
          <DisplayText size={24} leading={1.33} style={styles.center}>{`${page.rematchScoreLine} vs. ${page.topOpponentName}`}</DisplayText>
        </Panel>
      </Reveal>
    </Poster>
  );
}

function PowerCouple({ page, pageNumber }: ChapterProps<"power-couple">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Callout name="stamp" tilted><FeatureText>{`You & ${page.partnerName}`}</FeatureText></Callout>
      <Reveal name="rise-2">
        <StatBoxes
          size={30}
          stats={[
            { value: `${page.winRatePercent}%`, label: "Win Rate" },
            { value: page.gamesTogether, label: "Games Together", enter: "scale-settle" },
          ]}
        />
      </Reveal>
      <Meter label="Win Rate Together" percent={page.winRatePercent} midpoint />
    </Poster>
  );
}

function PeoplesChampion({ page, pageNumber }: ChapterProps<"peoples-champion">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Callout name="crown">
        <FeatureText>{`${page.groupCoveragePercent}%`}</FeatureText>
        <View style={styles.labelGap}><Label size={12}>Of Your Group Played With</Label></View>
      </Callout>
      <Reveal name="audience">
        <StatBoxes stats={[{ value: page.uniquePartners, label: "Unique Partners" }, { value: page.uniqueOpponents, label: "Unique Opponents" }]} />
      </Reveal>
      <Meter label="Group Coverage" percent={page.groupCoveragePercent} />
    </Poster>
  );
}

function ChronicallyBooked({ page, pageNumber }: ChapterProps<"chronically-booked">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Reveal name="rise-1"><CourtCalendar year={page.calendarYear ?? 2026} dailyCounts={page.dailyCounts ?? []} /></Reveal>
      <StatBoxes
        size={30}
        stats={[
          { value: page.maxGamesInWeek, label: "Best Week", enter: "cal-dot-1" },
          { value: page.maxGamesInDay, label: "Best Day", enter: "cal-dot-2" },
        ]}
      />
      <StatBoxes size={30} stats={[{ value: page.activeDays, label: "Total Active Playing Days", enter: "cal-dot-3" }]} />
    </Poster>
  );
}

function PlotArmor({ page, pageNumber }: ChapterProps<"plot-armor">) {
  return (
    <Poster {...page} pageNumber={pageNumber} gap={10} bodyTop={12}>
      <PlotArmorShield />
      <Reveal name="rise-1">
        <StatBoxes size={30} stats={[{ value: page.closeWins, label: "Close Wins" }, { value: `${page.closeWinRatePercent}%`, label: "Clutch Rate" }]} />
      </Reveal>
      <Reveal name="rise-2">
        <Panel style={styles.centered}>
          <Label>Closest Victory</Label>
          <DisplayText size={36}>{page.closestVictoryScore}</DisplayText>
        </Panel>
      </Reveal>
      <Meter label="Clutch Win Rate" percent={page.closeWinRatePercent} midpoint />
    </Poster>
  );
}

function AlmostThere({ page, pageNumber }: ChapterProps<"almost-there">) {
  const scores = parseScorePair(page.closestLossScore);
  return (
    <Poster {...page} pageNumber={pageNumber} gap={10} bodyTop={12}>
      <NetClip />
      <Reveal name="rise-1"><StatBoxes size={36} stats={[{ value: page.narrowLosses, label: "Narrow Losses" }]} /></Reveal>
      <Reveal name="almost-marker">
        <Panel style={styles.centered}>
          <Label>Closest Loss</Label>
          <DisplayText size={30}>{page.closestLossScore}</DisplayText>
          <RellyText variant="bold" style={styles.small}>vs. {page.closestLossOpponent}</RellyText>
        </Panel>
      </Reveal>
      {scores ? (
        <Split
          left={{ label: "You", value: Math.min(...scores), color: colors.surface }}
          right={{ label: page.closestLossOpponent, value: Math.max(...scores), color: colors.ink }}
        />
      ) : null}
    </Poster>
  );
}

function GroupMenace({ page, pageNumber }: ChapterProps<"group-menace">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Callout name="menace-tilt">
        <FeatureText>{page.uniqueOpponentsDefeated}</FeatureText>
        <View style={styles.labelGap}><Label size={12}>Different Opponents Defeated</Label></View>
      </Callout>
      <Reveal name="rise-2"><StatBoxes stats={[{ value: page.totalWins, label: "Total Wins" }]} /></Reveal>
    </Poster>
  );
}

function SerialRematcher({ page, pageNumber }: ChapterProps<"serial-rematcher">) {
  const record = parseScorePair(page.recordLabel);
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Callout name="flip-target">
        <Label>Most Repeated Matchup</Label>
        <FeatureText>{page.opponentName}</FeatureText>
      </Callout>
      <Reveal name="rise-2">
        <StatBoxes size={30} stats={[{ value: page.matchesCount, label: "Matches" }, { value: page.recordLabel, label: "Head-to-Head" }]} />
      </Reveal>
      {record ? (
        <Split
          left={{ label: "Wins", value: record[0], color: colors.accent }}
          right={{ label: "Losses", value: record[1], color: colors.ink }}
        />
      ) : null}
    </Poster>
  );
}

function LoyaltyAward({ page, pageNumber }: ChapterProps<"loyalty-award">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Callout name="stamp" tilted>
        <FeatureText>{page.partnerName}</FeatureText>
        <View style={styles.underline}><DrawnLine shape="straight" /></View>
      </Callout>
      <Reveal name="rise-2">
        <StatBoxes size={30} stats={[{ value: `${page.sharePercent}%`, label: "Of Your Games" }, { value: page.gamesTogether, label: "Played Together" }]} />
      </Reveal>
      <Meter label="Share of Your Games" percent={page.sharePercent} />
    </Poster>
  );
}

function GroupCelebrity({ page, pageNumber }: ChapterProps<"group-celebrity">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Reveal name="celeb-fan">
        <StatBoxes size={30} stats={[{ value: page.uniquePartners, label: "Partners" }, { value: page.uniqueOpponents, label: "Opponents" }]} />
      </Reveal>
      <Reveal name="rise-2">
        <Panel style={styles.centered}>
          <Label>Most Familiar Face</Label>
          <DisplayText size={24} leading={1.33} style={styles.center}>{page.topPersonName}</DisplayText>
          <MonoText size={12}>{`${page.topPersonMatches} matches`}</MonoText>
        </Panel>
      </Reveal>
    </Poster>
  );
}

function DynamicDuo({ page, pageNumber }: ChapterProps<"dynamic-duo">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Callout name="stamp" tilted>
        <Label>Group&apos;s Top Pairing</Label>
        <FeatureText>{page.pairLabel}</FeatureText>
        <View style={styles.underline}><DrawnLine shape="arc" /></View>
      </Callout>
      <StatBoxes
        size={30}
        stats={[
          { value: page.gamesTogether, label: "Games Together", enter: "duo-left" },
          { value: `${page.winRatePercent}%`, label: "Combined Win %", enter: "duo-right" },
        ]}
      />
      <Meter label="Combined Win Rate" percent={page.winRatePercent} midpoint />
    </Poster>
  );
}

function UpsetOfTheSeason({ page, pageNumber }: ChapterProps<"upset-of-the-season">) {
  const scores = parseScorePair(page.scoreLine);
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Reveal name="rise-1">
        <Panel style={styles.centered}>
          <Reveal name="upset-winner"><DisplayText size={20} leading={1.4} style={styles.center}>{page.winnersLabel}</DisplayText></Reveal>
          <Label>defeated</Label>
          <DisplayText size={20} leading={1.4} style={styles.center}>{page.opponentsLabel}</DisplayText>
        </Panel>
      </Reveal>
      <Reveal name="upset-gap">
        <StatStrip stats={[{ value: page.gapDupr, label: "Rating Gap" }, { value: page.scoreLine, label: "Final" }]} />
      </Reveal>
      {scores ? (
        <Split
          left={{ label: "Winners", value: Math.max(...scores), color: colors.accent }}
          right={{ label: "Favorites", value: Math.min(...scores), color: colors.ink }}
        />
      ) : null}
    </Poster>
  );
}

function GroupVillain({ page, pageNumber }: ChapterProps<"group-villain">) {
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Callout name="villain-tag" tilted>
        <Label>Group Villain</Label>
        <FeatureText>{page.playerName}</FeatureText>
      </Callout>
      <Reveal name="rise-2">
        <StatBoxes size={30} stats={[{ value: page.uniquePlayersDefeated, label: "Players Defeated" }, { value: page.totalWins, label: "Total Wins" }]} />
      </Reveal>
    </Poster>
  );
}

function PlotTwist({ page, pageNumber }: ChapterProps<"plot-twist">) {
  const scores = parseScorePair(page.scoreLine);
  return (
    <Poster {...page} pageNumber={pageNumber}>
      <Reveal name="rise-1">
        <Panel style={styles.centered}>
          <Label>Unexpected Loss vs.</Label>
          <DisplayText size={24} leading={1.33} style={styles.center}>{page.opponentLabel}</DisplayText>
        </Panel>
      </Reveal>
      <Reveal name="rise-2">
        <StatStrip stats={[{ value: page.gapDupr, label: "Favored By" }, { value: page.scoreLine, label: "Final", enter: "twist-tile" }]} />
      </Reveal>
      {scores ? (
        <Split
          left={{ label: "You", value: Math.min(...scores), color: colors.surface }}
          right={{ label: "Opp", value: Math.max(...scores), color: colors.ink }}
        />
      ) : null}
    </Poster>
  );
}

/** Draws any chapter of the book, as `RecapChapterPage` does on the PWA. */
export function RecapChapter({ page, pageNumber }: { readonly page: RecapPageData; readonly pageNumber: number }) {
  switch (page.kind) {
    case "year-intro": return <YearIntro page={page} pageNumber={pageNumber} />;
    case "regular": return <Regular page={page} pageNumber={pageNumber} />;
    case "personality": return <Personality page={page} pageNumber={pageNumber} />;
    case "winning-numbers": return <WinningNumbers page={page} pageNumber={pageNumber} />;
    case "partner": return <PartnerChapter page={page} pageNumber={pageNumber} />;
    case "giant-slayer": return <GiantSlayer page={page} pageNumber={pageNumber} />;
    case "rating-journey": return <RatingJourney page={page} pageNumber={pageNumber} />;
    case "group-identity": return <GroupIdentity page={page} pageNumber={pageNumber} />;
    case "nemesis": return <Nemesis page={page} pageNumber={pageNumber} />;
    case "its-complicated": return <ItsComplicated page={page} pageNumber={pageNumber} />;
    case "unfinished-business": return <UnfinishedBusiness page={page} pageNumber={pageNumber} />;
    case "revenge-tour": return <RevengeTour page={page} pageNumber={pageNumber} />;
    case "power-couple": return <PowerCouple page={page} pageNumber={pageNumber} />;
    case "peoples-champion": return <PeoplesChampion page={page} pageNumber={pageNumber} />;
    case "chronically-booked": return <ChronicallyBooked page={page} pageNumber={pageNumber} />;
    case "plot-armor": return <PlotArmor page={page} pageNumber={pageNumber} />;
    case "almost-there": return <AlmostThere page={page} pageNumber={pageNumber} />;
    case "group-menace": return <GroupMenace page={page} pageNumber={pageNumber} />;
    case "serial-rematcher": return <SerialRematcher page={page} pageNumber={pageNumber} />;
    case "loyalty-award": return <LoyaltyAward page={page} pageNumber={pageNumber} />;
    case "glow-up": return <GlowUp page={page} pageNumber={pageNumber} />;
    case "comeback-arc": return <ComebackArc page={page} pageNumber={pageNumber} />;
    case "group-celebrity": return <GroupCelebrity page={page} pageNumber={pageNumber} />;
    case "dynamic-duo": return <DynamicDuo page={page} pageNumber={pageNumber} />;
    case "upset-of-the-season": return <UpsetOfTheSeason page={page} pageNumber={pageNumber} />;
    case "group-villain": return <GroupVillain page={page} pageNumber={pageNumber} />;
    case "plot-twist": return <PlotTwist page={page} pageNumber={pageNumber} />;
    case "wrap": return <WrapChapter page={page} pageNumber={pageNumber} />;
  }
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: "center" },
  selfCenter: { alignSelf: "center" },
  centered: { alignItems: "center", gap: 4 },
  upper: { textTransform: "uppercase" },
  soft: { color: RECAP_COLORS.softInk },
  label: { textTransform: "uppercase", textAlign: "center", color: RECAP_COLORS.softInk },
  labelGap: { marginTop: 8 },
  topGap: { marginTop: 6 },
  tilted: { transform: [{ rotate: "-1deg" }] },
  heavyRules: { borderTopWidth: 3, borderBottomWidth: 3 },
  underline: { marginTop: 8 },
  small: { fontSize: 12, lineHeight: 16, color: colors.ink, textAlign: "center" },
  groupName: { fontSize: 11, lineHeight: 16.5, color: RECAP_COLORS.softInk, marginTop: 2, textAlign: "center" },
  explainer: { fontSize: 12, lineHeight: 16.5, color: RECAP_COLORS.softInk, textAlign: "center", marginTop: 2 },
  total: { flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end", gap: 16, paddingVertical: 20 },
  openCourt: {
    alignItems: "center",
    padding: 20,
    gap: 6,
    borderRadius: 12,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "rgba(0, 0, 0, 0.4)",
    backgroundColor: "rgba(255, 255, 255, 0.7)",
  },
  openCourtText: { fontSize: 12, lineHeight: 16, textAlign: "center", color: colors.mutedStrong },
  personality: { alignItems: "center" },
  personalityLine: { fontSize: 12, lineHeight: 16, letterSpacing: 0.72, textTransform: "uppercase", marginTop: 8, textAlign: "center", color: colors.ink },
  description: { fontSize: 14, lineHeight: 19.25, textAlign: "center", color: RECAP_COLORS.softInk, marginTop: 4 },
  traits: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: 8 },
  trait: { borderBottomWidth: 2, borderColor: colors.ink, paddingVertical: 4 },
  versus: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  versusSide: { alignItems: "center", gap: 6 },
  youCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  versusPill: { borderRadius: 999, backgroundColor: colors.ink, paddingHorizontal: 12, paddingVertical: 4 },
  versusPillText: { color: colors.white },
  squad: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  squadRule: { marginVertical: 10 },
  milestone: {
    marginTop: 4,
    borderWidth: 2,
    borderColor: colors.ink,
    borderRadius: 999,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    paddingVertical: 2,
  },
});
