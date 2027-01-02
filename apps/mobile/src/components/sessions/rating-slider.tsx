import { useState } from "react";
import { StyleSheet, View, type GestureResponderEvent } from "react-native";

import { getSkillTier } from "@relly/core";
import { borders, colors, tones } from "@relly/design-tokens";
import { RellyText } from "@/components/ui";

const MIN = 2;
const MAX = 6;
const STEP = 0.25;
const THUMB = 24;

const clamp = (value: number) => Math.min(MAX, Math.max(MIN, Math.round(value / STEP) * STEP));

/** A guest's starting rating, from 2 to 6 in quarter steps, as on the PWA. */
export function RatingSlider({ value, onChange }: { readonly value: number; readonly onChange: (value: number) => void }) {
  const [width, setWidth] = useState(0);
  const tier = getSkillTier(value);
  const percent = ((value - MIN) / (MAX - MIN)) * 100;
  const follow = (event: GestureResponderEvent) => {
    if (width <= THUMB) return;
    const ratio = (event.nativeEvent.locationX - THUMB / 2) / (width - THUMB);
    onChange(clamp(MIN + ratio * (MAX - MIN)));
  };
  return (
    <View style={styles.field}>
      <View style={styles.heading}>
        <RellyText variant="bold" style={styles.label}>Guest Rating</RellyText>
        <RellyText variant="mono" style={styles.value}>{value.toFixed(2)}</RellyText>
      </View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Guest Rating"
        accessibilityValue={{ min: MIN, max: MAX, now: value }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) =>
          onChange(clamp(value + (nativeEvent.actionName === "increment" ? STEP : -STEP)))
        }
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={follow}
        onResponderMove={follow}
        style={styles.touch}
      >
        <View pointerEvents="none" style={styles.track}>
          <View style={[styles.fill, { width: `${percent}%` }]} />
        </View>
        <View pointerEvents="none" style={styles.rail}>
          <View style={[styles.thumb, { left: `${percent}%` }]} />
        </View>
      </View>
      <RellyText style={styles.tier}>
        {tier.name} · {tier.shortDescription}
      </RellyText>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 4 },
  heading: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: { fontSize: 14, color: colors.ink },
  value: { fontSize: 16, color: colors.ink },
  touch: { height: 40, justifyContent: "center" },
  track: {
    height: 12,
    overflow: "hidden",
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: 6,
    backgroundColor: tones.neutral100,
  },
  fill: { height: "100%", backgroundColor: colors.accent },
  rail: { position: "absolute", left: 0, right: THUMB, top: (40 - THUMB) / 2, height: THUMB },
  thumb: {
    position: "absolute",
    width: THUMB,
    height: THUMB,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: THUMB / 2,
    backgroundColor: colors.white,
  },
  tier: { fontSize: 12, lineHeight: 16, color: colors.mutedStrong },
});
