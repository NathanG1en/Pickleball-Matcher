import { useRouter } from "expo-router";
import { StyleSheet, View } from "react-native";

import { colors, radii } from "@relly/design-tokens";
import { ChevronRightIcon, RellyMascot, RellyText } from "@/components/ui";
import { RECAP_ROUTE_FROM_HOME } from "@/lib/recap/routes";
import { PressBox } from "./press-box";

/** The way into the recap from Home. Relly peeks over it until the recap has been opened. */
export function HomeRecapCard({ year, opened }: { readonly year: number; readonly opened: boolean }) {
  const router = useRouter();
  return (
    <View>
      {opened ? null : (
        <View pointerEvents="none" style={styles.mascot}>
          <RellyMascot pose="peek" size="md" hideExclamation />
        </View>
      )}
      <PressBox style={styles.card} onPress={() => router.push(RECAP_ROUTE_FROM_HOME)}>
        <View style={styles.copy}>
          <RellyText variant="display" style={styles.title}>{`YOUR ${year} RECAP`}</RellyText>
          <RellyText variant="bold" style={styles.description}>Relive your matches, partners, and highlights.</RellyText>
        </View>
        <ChevronRightIcon size={20} color={colors.ink} />
      </PressBox>
    </View>
  );
}

const styles = StyleSheet.create({
  mascot: { position: "absolute", top: -87, right: 18, zIndex: 1 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 16,
    borderRadius: radii.card,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  copy: { flex: 1 },
  title: { fontSize: 24, lineHeight: 24, color: colors.ink },
  description: { fontSize: 12, lineHeight: 16, marginTop: 4, color: colors.ink },
});
