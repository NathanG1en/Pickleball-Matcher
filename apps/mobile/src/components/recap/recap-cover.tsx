import { ScrollView, StyleSheet, View } from "react-native";

import { colors } from "@relly/design-tokens";
import { RecapBall } from "./recap-ball";
import { useRecapMotion } from "./recap-motion";
import { DashedRule, DisplayText, MonoText, POSTER_INSET, usePosterSizes } from "./recap-poster";

/** The front of the book: the year inside a court outline, with a single ball. */
export function RecapCover({ year, playerName }: { readonly year: number; readonly playerName: string }) {
  const sizes = usePosterSizes();
  const { active, reduced } = useRecapMotion();
  return (
    <View style={styles.cover}>
      <ScrollView contentContainerStyle={styles.content} alwaysBounceVertical={false} showsVerticalScrollIndicator={false}>
        <DisplayText size={sizes.coverTitle} leading={0.83} style={styles.upper}>{"Pickleball\nRecap"}</DisplayText>
        <View style={styles.court} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          <View style={styles.kitchen} />
          <View style={styles.centreLine} />
          <View style={styles.net}><DashedRule /></View>
          <View style={styles.ball}><RecapBall size={112} still={reduced || !active} /></View>
          <View style={styles.year}>
            <DisplayText size={sizes.number} leading={0.8}>{year}</DisplayText>
          </View>
        </View>
        <View style={styles.signature}>
          <DisplayText size={sizes.coverName}>{`${playerName}'s season.`}</DisplayText>
          <MonoText size={10} style={styles.tagline}>Every game. Every connection.</MonoText>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: {
    flex: 1,
    borderWidth: 3,
    borderColor: colors.ink,
    borderTopLeftRadius: 6,
    borderBottomLeftRadius: 6,
    borderTopRightRadius: 16,
    borderBottomRightRadius: 16,
    backgroundColor: colors.accent,
    overflow: "hidden",
  },
  content: { flexGrow: 1, padding: POSTER_INSET - 3 },
  upper: { textTransform: "uppercase" },
  court: { flex: 1, minHeight: 190, marginVertical: 24, borderWidth: 2, borderColor: colors.ink },
  kitchen: { position: "absolute", left: 0, right: 0, top: "38%", height: "24%", borderTopWidth: 2, borderBottomWidth: 2, borderColor: colors.ink },
  centreLine: { position: "absolute", top: 0, bottom: 0, left: "50%", width: 2, backgroundColor: colors.ink },
  net: { position: "absolute", left: 0, right: 0, top: "50%" },
  ball: { position: "absolute", top: 0, right: 4 },
  year: { position: "absolute", left: -3, bottom: -5, paddingTop: 10, paddingRight: 10, backgroundColor: colors.accent },
  signature: { borderTopWidth: 2, borderColor: colors.ink, paddingTop: 14 },
  tagline: { marginTop: 8 },
});
