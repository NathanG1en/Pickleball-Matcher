import { useRouter } from "expo-router";
import { useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";

import type { ProfilePartnerSummary, ProfileRivalSummary } from "@relly/api-client";
import { formatSynergyPercent, toSynergyPercent } from "@relly/core";
import { borders, colors, radii, spacing } from "@relly/design-tokens";
import { BottomSheet, Card, ChevronRightIcon, RellyText } from "@/components/ui";

/**
 * 1:1 match of `BestPartnerCard` & `NoPartnerYetCard` in
 * `apps/web/src/components/players/profile-sections.tsx`.
 */
export function ChemistrySpotlightCard({
  bestPartner,
  emptyMessage = "Play with registered players to see who you click with.",
  linkToProfile = true,
}: {
  readonly bestPartner: {
    readonly username: string;
    readonly synergyScore: number;
    readonly matchesPlayed: number;
  } | null;
  readonly emptyMessage?: string;
  readonly linkToProfile?: boolean;
}) {
  const router = useRouter();
  const [explainerOpen, setExplainerOpen] = useState(false);

  const infoButton = (
    <Pressable
      onPress={() => setExplainerOpen(true)}
      accessibilityRole="button"
      accessibilityLabel="How synergy is calculated"
      hitSlop={10}
    >
      <View style={styles.infoBadge}>
        <RellyText variant="extrabold" style={styles.infoBadgeText}>
          i
        </RellyText>
      </View>
    </Pressable>
  );

  if (!bestPartner) {
    return (
      <>
        <Card style={styles.noPartnerCard}>
          <View style={styles.eyebrowRow}>
            <RellyText variant="extrabold" style={styles.eyebrowMuted}>
              Chemistry Spotlight
            </RellyText>
            {infoButton}
          </View>
          <RellyText variant="display" style={styles.noPartnerTitle}>
            NO PARTNER YET
          </RellyText>
          <RellyText variant="bold" style={styles.noPartnerDesc}>
            {emptyMessage}
          </RellyText>
        </Card>

        <BottomSheet
          visible={explainerOpen}
          onClose={() => setExplainerOpen(false)}
          title="HOW SYNERGY WORKS"
        >
          <RellyText variant="body" style={styles.explainerCopy}>
            Play doubles matches with other registered accounts in your groups to discover your
            best partner and unlock mutual chemistry scores.
          </RellyText>
        </BottomSheet>
      </>
    );
  }

  const score = toSynergyPercent(bestPartner.synergyScore);
  const sign = formatSynergyPercent(score);
  const badgeBg = score > 0 ? "#D1FAE5" : score < 0 ? "#FFE4E6" : colors.white;
  const badgeColor = score > 0 ? "#022C22" : score < 0 ? "#4C0519" : colors.ink;

  return (
    <>
      <View style={styles.bestPartnerCard}>
        {/* Diagonal lime-to-yellow gradient (`bg-gradient-to-br from-accent to-warning`) */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="chemistryGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                <Stop offset="0%" stopColor={colors.accent} />
                <Stop offset="100%" stopColor={colors.warning} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#chemistryGrad)" />
          </Svg>
        </View>

        <View style={styles.bestPartnerContent}>
          <View style={styles.eyebrowRow}>
            <RellyText variant="extrabold" style={styles.eyebrowDark}>
              Chemistry Spotlight
            </RellyText>
            {infoButton}
          </View>

          <View style={styles.bestPartnerMainRow}>
            <RellyText variant="display" style={styles.bestPartnerTitle}>
              BEST PARTNER
            </RellyText>
            <View style={[styles.synergyPill, { backgroundColor: badgeBg }]}>
              <RellyText variant="mono" style={[styles.synergyPillText, { color: badgeColor }]}>
                {sign} SYNERGY
              </RellyText>
            </View>
          </View>

          <View style={styles.bestPartnerFooter}>
            {linkToProfile ? (
              <Pressable
                onPress={() =>
                  router.push({
                    pathname: "/players/[username]",
                    params: { username: bestPartner.username },
                  })
                }
                accessibilityRole="link"
              >
                <RellyText variant="mono" style={styles.partnerHandleLink}>
                  @{bestPartner.username}
                </RellyText>
              </Pressable>
            ) : (
              <RellyText variant="mono" style={styles.partnerHandle}>
                @{bestPartner.username}
              </RellyText>
            )}
            <RellyText variant="bold" style={styles.matchesTogether}>
              {bestPartner.matchesPlayed}{" "}
              {bestPartner.matchesPlayed === 1 ? "match" : "matches"} together
            </RellyText>
          </View>
        </View>
      </View>

      <BottomSheet
        visible={explainerOpen}
        onClose={() => setExplainerOpen(false)}
        title="HOW SYNERGY WORKS"
      >
        <RellyText variant="body" style={styles.explainerCopy}>
          Play doubles matches with other registered accounts in your groups to discover your
          best partner and unlock mutual chemistry scores.
        </RellyText>
      </BottomSheet>
    </>
  );
}

/**
 * 1:1 match of `PartnersInsightsSection` in
 * `apps/web/src/components/players/profile-insights-cards.tsx`:
 * - Head-to-Head Rivals (`Toughest Opponent` + `Best Matchup`, yellow W–L pill, `% W`, chevron)
 * - Top Partners (hairline-divided rows: name, `@username · N games · X% W`, chevron)
 * - Most Played With (same row layout)
 * - Dashed empty state when no matchup history exists
 */
export function ProfileMatchupsTab({
  topChemistryPartners,
  mostPlayedPartners,
  rivals,
}: {
  readonly topChemistryPartners: readonly ProfilePartnerSummary[];
  readonly mostPlayedPartners: readonly ProfilePartnerSummary[];
  readonly rivals: {
    readonly toughest: ProfileRivalSummary | null;
    readonly favorite: ProfileRivalSummary | null;
  };
}) {
  const router = useRouter();

  const hasRivals = Boolean(rivals.toughest || rivals.favorite);
  const hasAnyPartners = topChemistryPartners.length > 0 || mostPlayedPartners.length > 0;

  function openPlayer(username: string) {
    router.push({ pathname: "/players/[username]", params: { username } });
  }

  if (!hasAnyPartners && !hasRivals) {
    return (
      <View style={styles.dashedCard}>
        <RellyText variant="extrabold" style={styles.emptyTitle}>
          No matchup history yet
        </RellyText>
        <RellyText variant="bold" style={styles.emptyDesc}>
          Play doubles with registered players to unlock partner & rival stats.
        </RellyText>
      </View>
    );
  }

  const rivalRows: { readonly label: string; readonly rival: ProfileRivalSummary }[] = [];
  if (rivals.toughest) {
    rivalRows.push({ label: "Toughest Opponent", rival: rivals.toughest });
  }
  if (rivals.favorite) {
    rivalRows.push({ label: "Best Matchup", rival: rivals.favorite });
  }

  return (
    <View style={styles.stack}>
      {hasRivals ? (
        <Card style={styles.sectionCard}>
          <RellyText variant="extrabold" style={styles.sectionTitle}>
            Head-to-Head Rivals
          </RellyText>
          <View style={styles.dividedList}>
            {rivalRows.map(({ label, rival }, idx) => (
              <Pressable
                key={`${label}-${rival.accountId}`}
                onPress={() => openPlayer(rival.username)}
                accessibilityRole="button"
              >
                <View style={[styles.rivalRow, idx > 0 && styles.rowBorder]}>
                  <View style={styles.flex}>
                    <RellyText variant="bold" style={styles.rivalLabel}>
                      {label}
                    </RellyText>
                    <RellyText variant="extrabold" style={styles.personName} numberOfLines={1}>
                      {rival.name}
                    </RellyText>
                    <RellyText variant="mono" style={styles.personMeta} numberOfLines={1}>
                      @{rival.username}
                    </RellyText>
                  </View>

                  <View style={styles.rivalRight}>
                    <View style={styles.rivalRecordCol}>
                      <View style={styles.rivalPill}>
                        <RellyText variant="mono" style={styles.rivalPillText}>
                          {rival.wins}W–{rival.losses}L
                        </RellyText>
                      </View>
                      <RellyText variant="mono" style={styles.rivalWinPct}>
                        {rival.winRate}% W
                      </RellyText>
                    </View>
                    <ChevronRightIcon size={16} color={colors.mutedStrong} />
                  </View>
                </View>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}

      {topChemistryPartners.length > 0 ? (
        <Card style={styles.sectionCard}>
          <RellyText variant="extrabold" style={styles.sectionTitle}>
            Top Partners
          </RellyText>
          <View style={styles.dividedList}>
            {topChemistryPartners.map((partner, idx) => (
              <Pressable
                key={partner.accountId}
                onPress={() => openPlayer(partner.username)}
                accessibilityRole="button"
              >
                <View style={[styles.partnerRow, idx > 0 && styles.rowBorder]}>
                  <View style={styles.flex}>
                    <RellyText variant="extrabold" style={styles.personName} numberOfLines={1}>
                      {partner.name}
                    </RellyText>
                    <RellyText variant="mono" style={styles.personMeta} numberOfLines={1}>
                      @{partner.username} · {partner.matchesPlayed}{" "}
                      {partner.matchesPlayed === 1 ? "game" : "games"} · {partner.winRate}% W
                    </RellyText>
                  </View>
                  <ChevronRightIcon size={16} color={colors.mutedStrong} />
                </View>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}

      {mostPlayedPartners.length > 0 ? (
        <Card style={styles.sectionCard}>
          <RellyText variant="extrabold" style={styles.sectionTitle}>
            Most Played With
          </RellyText>
          <View style={styles.dividedList}>
            {mostPlayedPartners.map((partner, idx) => (
              <Pressable
                key={partner.accountId}
                onPress={() => openPlayer(partner.username)}
                accessibilityRole="button"
              >
                <View style={[styles.partnerRow, idx > 0 && styles.rowBorder]}>
                  <View style={styles.flex}>
                    <RellyText variant="extrabold" style={styles.personName} numberOfLines={1}>
                      {partner.name}
                    </RellyText>
                    <RellyText variant="mono" style={styles.personMeta} numberOfLines={1}>
                      @{partner.username} · {partner.matchesPlayed}{" "}
                      {partner.matchesPlayed === 1 ? "game" : "games"} · {partner.winRate}% W
                    </RellyText>
                  </View>
                  <ChevronRightIcon size={16} color={colors.mutedStrong} />
                </View>
              </Pressable>
            ))}
          </View>
        </Card>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrowRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  eyebrowDark: { fontSize: 12, color: "#171717" },
  eyebrowMuted: { fontSize: 12, color: colors.mutedStrong },
  infoBadge: {
    width: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: "rgba(0,0,0,0.45)",
    backgroundColor: "rgba(255,255,255,0.85)",
    alignItems: "center",
    justifyContent: "center",
  },
  infoBadgeText: { fontSize: 10, lineHeight: 12, color: colors.ink },
  explainerCopy: { fontSize: 14, lineHeight: 20, color: colors.mutedStrong },

  noPartnerCard: { gap: 4, borderRadius: 20 },
  noPartnerTitle: { fontSize: 22, lineHeight: 24, color: "#262626", marginTop: 2 },
  noPartnerDesc: { fontSize: 12, lineHeight: 18, color: colors.mutedStrong },

  bestPartnerCard: {
    borderRadius: 20,
    borderWidth: borders.default,
    borderColor: colors.ink,
    overflow: "hidden",
  },
  bestPartnerContent: { padding: spacing.lg, gap: 8 },
  bestPartnerMainRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  bestPartnerTitle: { fontSize: 28, lineHeight: 30, color: colors.ink },
  synergyPill: {
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    paddingHorizontal: 12,
    paddingVertical: 4,
  },
  synergyPillText: { fontSize: 13, color: colors.ink },
  bestPartnerFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  partnerHandleLink: {
    fontSize: 14,
    color: "#171717",
    textDecorationLine: "underline",
  },
  partnerHandle: { fontSize: 14, color: "#171717" },
  matchesTogether: { fontSize: 12, color: "#262626" },

  stack: { gap: 14 },
  sectionCard: { gap: 10, borderRadius: 20 },
  sectionTitle: { fontSize: 15, color: colors.ink },
  dividedList: { borderTopWidth: 1, borderTopColor: colors.divider },
  rowBorder: { borderTopWidth: 1, borderTopColor: colors.divider },
  flex: { flex: 1 },

  rivalRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 12,
  },
  rivalLabel: { fontSize: 12, color: colors.mutedStrong },
  personName: { fontSize: 15, color: colors.ink, marginTop: 1 },
  personMeta: { fontSize: 12, color: colors.mutedStrong, marginTop: 2 },
  rivalRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  rivalRecordCol: { alignItems: "flex-end" },
  rivalPill: {
    backgroundColor: colors.warning,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  rivalPillText: { fontSize: 12, color: colors.ink },
  rivalWinPct: { fontSize: 11, color: colors.mutedStrong, marginTop: 3 },

  partnerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
    paddingVertical: 12,
  },

  dashedCard: {
    backgroundColor: colors.white,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: colors.ink,
    borderRadius: 20,
    padding: spacing.xl,
    alignItems: "center",
    gap: 6,
  },
  emptyTitle: { fontSize: 15, color: colors.ink, textAlign: "center" },
  emptyDesc: { fontSize: 12, color: colors.mutedStrong, textAlign: "center", lineHeight: 18 },
});
