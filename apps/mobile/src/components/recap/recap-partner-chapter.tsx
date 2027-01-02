import { StyleSheet, View } from "react-native";
import Svg, { Polyline } from "react-native-svg";

import type { RecapPageData } from "@relly/core/recap/pages";
import { formatSynergyPercent } from "@relly/core/synergy/display";
import { colors } from "@relly/design-tokens";
import { PlayerAvatar, RellyText } from "@/components/ui";
import { Reveal } from "./recap-motion";
import { DashedRule, DisplayText, MonoText, Poster, usePosterSizes } from "./recap-poster";
import { RECAP_COLORS } from "./recap-theme";

type PartnerPage = Extract<RecapPageData, { kind: "partner" }>;

/** The tag hanging under the pop-up: synergy when it's known, else the shared win rate. */
function getTag(page: PartnerPage) {
  const { synergyPercent: synergy, winRateTogether } = page;
  if (synergy !== null) {
    return {
      text: `${formatSynergyPercent(synergy)} Synergy`,
      background: synergy > 0 ? RECAP_COLORS.synergyUp : synergy < 0 ? RECAP_COLORS.synergyDown : colors.white,
      color: synergy > 0 ? RECAP_COLORS.synergyUpText : synergy < 0 ? RECAP_COLORS.synergyDownText : colors.ink,
    };
  }
  if (winRateTogether === null) return null;
  return { text: `${winRateTogether}% Win Rate Together`, background: colors.accent, color: colors.ink };
}

/** Your favourite partner, on a flap that folds up out of the page. */
export function PartnerChapter({ page, pageNumber }: { readonly page: PartnerPage; readonly pageNumber: number }) {
  const sizes = usePosterSizes();
  if (!page.partnerName) {
    return (
      <Poster kind={page.kind} headline={page.headline} pageNumber={pageNumber}>
        <RellyText variant="bold" style={styles.empty}>{page.subtitle}</RellyText>
      </Poster>
    );
  }

  const tag = getTag(page);
  return (
    <Poster {...page} pageNumber={pageNumber} bodyTop={12} gap={0}>
      <View style={styles.scene}>
        <Reveal name="popup-hinge" origin="bottom center" style={styles.flap}>
          <Reveal name="popup-avatar" style={styles.avatar}>
            <PlayerAvatar name={page.partnerName} color={page.avatarColor} avatarIcon={page.avatarIcon} size={80} />
          </Reveal>
          <Reveal name="popup-spring" origin="bottom center" style={styles.spring}>
            <Svg width={28} height={36} viewBox="0 0 28 36">
              <Polyline points="14,0 3,4.5 25,9 3,13.5 25,18 3,22.5 25,27 3,31.5 14,36" fill="none" stroke={colors.ink} strokeWidth={2.5} strokeLinejoin="round" />
            </Svg>
          </Reveal>
          <View style={styles.name}>
            <DisplayText size={sizes.partner} leading={0.95} style={styles.center}>{page.partnerName}</DisplayText>
            {page.partnerUsername ? <MonoText size={12} style={styles.username}>{`@${page.partnerUsername}`}</MonoText> : null}
          </View>
        </Reveal>
        <View style={styles.crease}><DashedRule opacity={0.4} /></View>
        {tag ? (
          <Reveal name="popup-tag" origin="top center" style={[styles.tag, { backgroundColor: tag.background }]}>
            <View style={styles.pin} />
            <MonoText size={14} leading={1.43} style={[styles.upper, { color: tag.color }]}>{tag.text}</MonoText>
          </Reveal>
        ) : null}
        <MonoText size={12} style={[styles.upper, styles.count]}>
          {`${page.matchesTogether} ${page.matchesTogether === 1 ? "match" : "matches"} together`}
        </MonoText>
      </View>
    </Poster>
  );
}

const styles = StyleSheet.create({
  empty: { fontSize: 13, lineHeight: 21, color: RECAP_COLORS.softInk },
  center: { textAlign: "center" },
  upper: { textTransform: "uppercase" },
  scene: { alignItems: "center" },
  flap: { alignItems: "center", maxWidth: "100%" },
  avatar: { zIndex: 1 },
  spring: { marginTop: -2 },
  name: { alignItems: "center", marginTop: -2, paddingHorizontal: 4, paddingVertical: 12 },
  username: { marginTop: 4, color: RECAP_COLORS.softInk },
  crease: { width: 208 },
  tag: { marginTop: 16, borderWidth: 2, borderColor: colors.ink, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 4 },
  pin: {
    position: "absolute",
    top: -9,
    left: "50%",
    marginLeft: -4,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: RECAP_COLORS.comeback,
  },
  count: { marginTop: 10 },
});
