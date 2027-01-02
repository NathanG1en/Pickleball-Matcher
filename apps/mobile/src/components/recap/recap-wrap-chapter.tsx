import { useEffect, useRef, useState, type ComponentRef } from "react";
import { StyleSheet, View } from "react-native";

import { getWrapSummaryRows, type RecapPageData } from "@relly/core/recap/pages";
import { colors } from "@relly/design-tokens";
import { Button, RellyText } from "@/components/ui";
import { shareRecapCard } from "@/lib/recap/share-recap";
import { Reveal } from "./recap-motion";
import { DisplayText, MonoText, Poster, usePosterSizes } from "./recap-poster";
import { RecapShareCard } from "./recap-share-card";
import { RECAP_COLORS } from "./recap-theme";

const SHARE_LABEL = { idle: "SHARE RECAP", sharing: "PREPARING...", failed: "COULD NOT SHARE RECAP" } as const;

/** The closing poster: the season on one page, ready to share. */
export function WrapChapter({ page, pageNumber }: { readonly page: Extract<RecapPageData, { kind: "wrap" }>; readonly pageNumber: number }) {
  const sizes = usePosterSizes();
  const shareCard = useRef<ComponentRef<typeof View>>(null);
  const [status, setStatus] = useState<keyof typeof SHARE_LABEL>("idle");

  useEffect(() => {
    if (status !== "failed") return;
    const timer = setTimeout(() => setStatus("idle"), 2000);
    return () => clearTimeout(timer);
  }, [status]);

  async function share() {
    setStatus("sharing");
    try {
      await shareRecapCard(shareCard, {
        title: `${page.playerName}'s ${page.year} Pickleball Recap`,
        text: page.shareText,
      });
      setStatus("idle");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <View style={styles.flex}>
      {/* The image to share, hidden behind the poster. It must be laid out to be captured. */}
      <View style={styles.shareCard} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <RecapShareCard ref={shareCard} page={page} />
      </View>
      <Poster
        kind={page.kind}
        headline={page.headline}
        pageNumber={pageNumber}
        bodyTop={18}
        gap={0}
        action={
          <View style={styles.share}>
            <Button
              label={SHARE_LABEL[status]}
              accessibilityLabel={status === "idle" ? "Share Recap" : SHARE_LABEL[status]}
              size="sm"
              disabled={status === "sharing"}
              onPress={() => void share()}
              style={styles.shareButton}
            />
          </View>
        }
      >
        <Reveal name="rise-1">
          <View style={styles.name}>
            <DisplayText size={sizes.keepsakeName} leading={0.95}>{page.playerName}</DisplayText>
            <MonoText size={11} style={styles.meta}>{`${page.year}${page.archetype ? ` · ${page.archetype}` : ""}`}</MonoText>
          </View>
          <View style={styles.total}>
            <DisplayText size={sizes.number} leading={0.85}>{page.totalMatches}</DisplayText>
            <DisplayText size={24} leading={0.95} style={styles.upper}>{"Matches\nplayed."}</DisplayText>
          </View>
          <View style={styles.details}>
            {getWrapSummaryRows(page).map((row) => (
              <View key={row.label} style={styles.row}>
                <MonoText size={10} style={[styles.upper, styles.rowLabel]}>{row.label}</MonoText>
                <RellyText variant="extrabold" style={styles.rowValue}>{row.value}</RellyText>
              </View>
            ))}
          </View>
        </Reveal>
      </Poster>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  shareCard: { position: "absolute", top: 16, left: 12 },
  share: { marginBottom: 18 },
  shareButton: { minHeight: 44 },
  upper: { textTransform: "uppercase" },
  name: { borderBottomWidth: 2, borderColor: colors.ink, paddingBottom: 14 },
  meta: { marginTop: 8 },
  total: { flexDirection: "row", alignItems: "flex-end", gap: 20, paddingVertical: 16 },
  details: { borderTopWidth: 2, borderColor: colors.ink },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 7, borderBottomWidth: 1, borderColor: "rgba(0, 0, 0, 0.2)" },
  rowLabel: { width: 116, color: RECAP_COLORS.softInk },
  rowValue: { flex: 1, fontSize: 12, lineHeight: 18, textAlign: "right", color: colors.ink },
});
