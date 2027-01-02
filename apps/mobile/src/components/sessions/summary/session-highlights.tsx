import { useMemo, useRef, useState, type ComponentRef, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Line, LinearGradient, Rect, Stop } from "react-native-svg";

import {
  getPlayerWinLossMap,
  getSessionHighlights,
  toTitleCase,
  type ClosestGame,
  type GameGroup,
  type PlayerRecord,
} from "@relly/core";
import { borders, colors, radii, spacing, tints } from "@relly/design-tokens";
import { RellyText } from "@/components/ui";
import { SectionHeading } from "../session-parts";

const INLINE_NAMES = 2;
const CARD_GAP = 12;
const plural = (count: number, word: string, many = `${word}s`) => `${count} ${count === 1 ? word : many}`;

type Detail = "tied" | "wins" | "partners";

/** Swipeable cards for the closest game, most wins and most partners. */
export function SessionHighlights({
  rounds,
  players,
}: {
  readonly rounds: readonly GameGroup[];
  readonly players: readonly PlayerRecord[];
}) {
  const scroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const [width, setWidth] = useState(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [detail, setDetail] = useState<Detail | null>(null);
  const highlights = useMemo(() => getSessionHighlights(rounds), [rounds]);
  const records = useMemo(() => getPlayerWinLossMap(rounds), [rounds]);
  const names = useMemo(() => new Map(players.map((p) => [p.id, toTitleCase(p.name)])), [players]);

  const closest = highlights.closestGames[0];
  if (!closest) return null;

  const namesOf = (ids: readonly string[]) =>
    ids.map((id) => names.get(id) ?? "Former Player").sort((a, b) => a.localeCompare(b));
  const describe = (game: ClosestGame) => {
    const team1Won = game.team1Score > game.team2Score;
    const winners = namesOf(team1Won ? game.team1 : game.team2).join(" & ");
    const losers = namesOf(team1Won ? game.team2 : game.team1).join(" & ");
    return {
      score: `${Math.max(game.team1Score, game.team2Score)}–${Math.min(game.team1Score, game.team2Score)}`,
      margin: Math.abs(game.team1Score - game.team2Score),
      matchup: `${winners} def. ${losers}`,
    };
  };
  const toggle = (next: Detail) => setDetail((shown) => (shown === next ? null : next));

  const info = describe(closest);
  const tied = highlights.closestGames.slice(1);
  const { mostWins, mostPartners } = highlights;
  const winNames = mostWins ? namesOf(mostWins.playerIds) : [];
  const partnerNames = mostPartners ? namesOf(mostPartners.playerIds) : [];
  const soleWinner = mostWins?.playerIds.length === 1 ? records.get(mostWins.playerIds[0]!) : undefined;
  const moreNames = (list: readonly string[]) =>
    list.length > INLINE_NAMES ? `+${plural(list.length - INLINE_NAMES, "more player")}` : null;

  const cards: ReactNode[] = [
    <HighlightCard
      key="closest"
      title="Nail-Biter"
      gradient={tints.nailBiter}
      link={tied.length > 0 ? `+${plural(tied.length, "tied match", "tied matches")}` : null}
      expanded={detail === "tied"}
      onPressLink={() => toggle("tied")}
    >
      <View style={styles.headline}>
        <RellyText variant="display" style={styles.big}>{info.score}</RellyText>
        <Pill text={`+${plural(info.margin, "pt")}`} />
        <NetCordArt />
      </View>
      <RellyText variant="bold" style={styles.body}>{info.matchup}</RellyText>
    </HighlightCard>,
  ];
  if (mostWins) {
    cards.push(
      <HighlightCard
        key="wins"
        title="Most Wins"
        gradient={tints.mostWins}
        footer={
          soleWinner
            ? `${soleWinner.wins}W – ${soleWinner.losses}L · ${soleWinner.winRate}% win rate`
            : `${plural(mostWins.count, "win")} each`
        }
        link={moreNames(winNames)}
        expanded={detail === "wins"}
        onPressLink={() => toggle("wins")}
      >
        <RellyText variant="display" style={styles.big}>{winNames.slice(0, INLINE_NAMES).join(" · ")}</RellyText>
      </HighlightCard>,
    );
  }
  if (mostPartners) {
    cards.push(
      <HighlightCard
        key="partners"
        title="Most Partners"
        gradient={tints.mostPartners}
        footer={partnerNames.slice(0, INLINE_NAMES).join(" · ")}
        link={moreNames(partnerNames)}
        expanded={detail === "partners"}
        onPressLink={() => toggle("partners")}
      >
        <View style={styles.headline}>
          <RellyText variant="display" style={styles.big}>{plural(mostPartners.count, "Partner")}</RellyText>
          {partnerNames.length > 1 ? <Pill text={`${partnerNames.length}-Way Tie`} /> : null}
        </View>
      </HighlightCard>,
    );
  }

  const cardWidth = Math.round(width * 0.84);
  const step = cardWidth + CARD_GAP;
  const lastOffset = Math.max(1, cards.length * step - CARD_GAP - width);

  return (
    <View style={styles.section} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <SectionHeading
        title="Highlights"
        subtitle={`Top moments from ${plural(highlights.completedGames, "completed game")}`}
      />
      {width > 0 ? (
        <ScrollView
          ref={scroller}
          horizontal
          showsHorizontalScrollIndicator={false}
          snapToInterval={step}
          decelerationRate="fast"
          scrollEventThrottle={32}
          onScroll={({ nativeEvent }) => {
            const x = nativeEvent.contentOffset.x;
            // The last card stops short of its own offset, so reaching the end counts as it.
            setActiveIndex(x >= lastOffset - 2 ? cards.length - 1 : Math.min(cards.length - 1, Math.max(0, Math.round(x / step))));
          }}
          style={styles.track}
          contentContainerStyle={styles.trackContent}
        >
          {cards.map((card, index) => (
            <View key={index} style={{ width: cardWidth }}>{card}</View>
          ))}
        </ScrollView>
      ) : null}
      {cards.length > 1 ? (
        <View style={styles.pager} accessibilityLabel="Highlight card pagination">
          {cards.map((_, index) => (
            <Pressable
              key={index}
              accessibilityRole="button"
              accessibilityLabel={`Show highlight ${index + 1} of ${cards.length}`}
              accessibilityState={{ selected: index === activeIndex }}
              hitSlop={10}
              style={styles.dotTarget}
              onPress={() => scroller.current?.scrollTo({ x: index * step, animated: true })}
            >
              <View style={[styles.dot, index === activeIndex && styles.dotActive]} />
            </Pressable>
          ))}
        </View>
      ) : null}
      {detail === "tied" && tied.length > 0 ? (
        <DetailBox title={`Tied ${info.margin}-point matches`} onClose={() => setDetail(null)}>
          {tied.map((game) => {
            const tiedInfo = describe(game);
            return (
              <RellyText key={game.id} variant="bold" style={styles.detailText}>
                <RellyText variant="extrabold" style={styles.detailStrong}>{tiedInfo.score}</RellyText>
                {" · "}
                {tiedInfo.matchup}
              </RellyText>
            );
          })}
        </DetailBox>
      ) : null}
      {detail === "wins" && mostWins ? (
        <DetailBox title={`All Most Wins (${plural(mostWins.count, "win")} each)`} onClose={() => setDetail(null)}>
          <RellyText variant="bold" style={styles.detailText}>{winNames.join(" · ")}</RellyText>
        </DetailBox>
      ) : null}
      {detail === "partners" && mostPartners ? (
        <DetailBox title={`All Most Partners (${plural(mostPartners.count, "partner")} each)`} onClose={() => setDetail(null)}>
          <RellyText variant="bold" style={styles.detailText}>{partnerNames.join(" · ")}</RellyText>
        </DetailBox>
      ) : null}
    </View>
  );
}

function HighlightCard({
  title,
  gradient,
  footer,
  link,
  expanded,
  onPressLink,
  children,
}: {
  readonly title: string;
  readonly gradient: readonly [string, string];
  readonly footer?: string;
  readonly link: string | null;
  readonly expanded: boolean;
  readonly onPressLink: () => void;
  readonly children: ReactNode;
}) {
  const gradientId = `highlight-${title.replace(/\W/g, "")}`;
  return (
    <View style={styles.card}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor={gradient[0]} />
              <Stop offset="1" stopColor={gradient[1]} />
            </LinearGradient>
          </Defs>
          <Rect width="100%" height="100%" fill={`url(#${gradientId})`} />
        </Svg>
      </View>
      <View style={styles.cardTop}>
        <RellyText variant="extrabold" style={styles.cardTitle}>{title}</RellyText>
        {children}
      </View>
      {footer || link ? (
        <View style={styles.cardFooter}>
          {footer ? <RellyText variant="bold" style={styles.body}>{footer}</RellyText> : null}
          {link ? (
            <Pressable accessibilityRole="button" accessibilityState={{ expanded }} hitSlop={8} onPress={onPressLink}>
              <RellyText variant="extrabold" style={styles.link}>{link} ›</RellyText>
            </Pressable>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

function Pill({ text }: { readonly text: string }) {
  return (
    <View style={styles.pill}>
      <RellyText variant="extrabold" style={styles.pillText}>{text}</RellyText>
    </View>
  );
}

/** A ball that just cleared the net. */
function NetCordArt() {
  return (
    <Svg width={84} height={46} viewBox="0 0 84 46" accessibilityElementsHidden>
      <Line x1={4} y1={43} x2={80} y2={43} stroke={colors.ink} strokeWidth={2} strokeLinecap="round" />
      <Line x1={42} y1={43} x2={42} y2={19} stroke={colors.ink} strokeWidth={4} />
      <Line x1={37} y1={19} x2={47} y2={19} stroke={colors.ink} strokeWidth={3} strokeLinecap="round" />
      <Circle cx={62} cy={35.6} r={6} fill={colors.accent} stroke={colors.ink} strokeWidth={1.5} />
      <Circle cx={60} cy={34} r={0.9} fill={colors.ink} />
      <Circle cx={64} cy={34.5} r={0.9} fill={colors.ink} />
      <Circle cx={61.8} cy={38} r={0.9} fill={colors.ink} />
    </Svg>
  );
}

function DetailBox({
  title,
  onClose,
  children,
}: {
  readonly title: string;
  readonly onClose: () => void;
  readonly children: ReactNode;
}) {
  return (
    <View style={styles.detail}>
      <View style={styles.detailHeader}>
        <RellyText variant="extrabold" style={styles.detailTitle}>{title}</RellyText>
        <Pressable accessibilityRole="button" accessibilityLabel={`Close ${title}`} hitSlop={10} onPress={onClose}>
          <RellyText variant="bold" style={styles.detailClose}>Close</RellyText>
        </Pressable>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: 12 },
  track: { marginHorizontal: -spacing.lg, flexGrow: 0 },
  trackContent: { paddingHorizontal: spacing.lg, gap: CARD_GAP },
  card: {
    flexGrow: 1,
    minHeight: 132,
    justifyContent: "space-between",
    gap: 8,
    padding: 16,
    borderRadius: 18,
    borderWidth: borders.default,
    borderColor: colors.ink,
    overflow: "hidden",
  },
  cardTop: { gap: 6 },
  cardTitle: { fontSize: 11, lineHeight: 15, letterSpacing: 1.1, textTransform: "uppercase", color: colors.mutedStrong },
  cardFooter: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  headline: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  big: { fontSize: 30, lineHeight: 36, color: colors.ink },
  body: { fontSize: 14, lineHeight: 19, color: colors.ink },
  link: { fontSize: 12, lineHeight: 17, textDecorationLine: "underline", color: colors.ink },
  pill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  pillText: { fontSize: 12, lineHeight: 16, color: colors.ink },
  pager: { flexDirection: "row", justifyContent: "center", gap: 6 },
  dotTarget: { padding: 4 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ink, opacity: 0.25 },
  dotActive: { width: 18, opacity: 1 },
  detail: {
    gap: 8,
    padding: 16,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  detailHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  detailTitle: { flex: 1, fontSize: 12, letterSpacing: 0.5, textTransform: "uppercase", color: colors.ink },
  detailClose: { fontSize: 12, textDecorationLine: "underline", color: colors.mutedStrong },
  detailText: { fontSize: 12, lineHeight: 18, color: colors.mutedStrong },
  detailStrong: { fontSize: 12, color: colors.ink },
});
