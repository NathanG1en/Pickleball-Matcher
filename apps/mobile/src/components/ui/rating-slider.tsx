import { useRef, useState } from "react";
import { Pressable, StyleSheet, View, type GestureResponderEvent } from "react-native";

import { getSkillTier } from "@relly/core";
import { borders, colors, radii } from "@relly/design-tokens";
import { RATING_MAX, RATING_MIN, RATING_STEP, ratingAtPosition, snapRating } from "@/lib/rating-steps";
import { RellyText } from "./relly-text";

const INSET = 12;
const DRAG_THRESHOLD = 4;
const LABELS = [2, 3, 4, 5, 6];

export interface RatingSliderProps {
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
}

/** Rating picker matching web's compact `RatingSlider`: tap or drag from 2.0 to 6.0 by quarters. */
export function RatingSlider({ label, value, onChange }: RatingSliderProps) {
  const [width, setWidth] = useState(0);
  const startX = useRef(0);
  const originX = useRef(0);
  const dragging = useRef(false);
  const tier = getSkillTier(value);
  const ratio = (value - RATING_MIN) / (RATING_MAX - RATING_MIN);
  const leftFor = (share: number) => INSET + Math.max(0, width - INSET * 2) * share;

  const moveTo = (pageX: number) => {
    const next = ratingAtPosition(pageX - originX.current, width, INSET);
    if (next !== value) onChange(next);
  };

  return (
    <View style={styles.group}>
      <View style={styles.labels}>
        <RellyText variant="extrabold" style={styles.label}>{label}</RellyText>
        <View style={styles.value}>
          <RellyText variant="mono" style={styles.valueText}>{value.toFixed(2)}</RellyText>
        </View>
      </View>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: RATING_MIN, max: RATING_MAX, now: value, text: `${value.toFixed(2)}, ${tier.name}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) =>
          onChange(snapRating(value + (nativeEvent.actionName === "increment" ? RATING_STEP : -RATING_STEP)))
        }
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderGrant={({ nativeEvent }: GestureResponderEvent) => {
          startX.current = nativeEvent.pageX;
          originX.current = nativeEvent.pageX - nativeEvent.locationX;
          dragging.current = false;
        }}
        onResponderMove={({ nativeEvent }: GestureResponderEvent) => {
          if (Math.abs(nativeEvent.pageX - startX.current) > DRAG_THRESHOLD) dragging.current = true;
          if (dragging.current) moveTo(nativeEvent.pageX);
        }}
        onResponderRelease={({ nativeEvent }: GestureResponderEvent) => moveTo(nativeEvent.pageX)}
        // A vertical swipe that starts here still scrolls the sheet.
        onResponderTerminationRequest={() => !dragging.current}
        style={styles.touch}
      >
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <View style={styles.track} />
          <View style={[styles.thumb, { left: leftFor(ratio) - 12 }]} />
        </View>
      </View>
      <View style={styles.ticks}>
        {LABELS.map((tick) => (
          <Pressable
            key={tick}
            onPress={() => onChange(tick)}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`Set rating to ${tick}`}
          >
            <RellyText variant="mono" style={styles.tick}>
              {tick.toFixed(1)}
            </RellyText>
          </Pressable>
        ))}
      </View>
      <RellyText style={styles.tier}>
        <RellyText variant="extrabold" style={styles.tierName}>{value.toFixed(2)} · {tier.name}</RellyText>
        {" — "}
        {tier.shortDescription}
      </RellyText>
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: 6 },
  labels: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: { fontSize: 12, letterSpacing: 0.3, textTransform: "uppercase", color: colors.ink },
  value: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  valueText: { fontSize: 12, lineHeight: 16, color: colors.ink },
  touch: { height: 28 },
  track: {
    position: "absolute",
    top: 10,
    left: 8,
    right: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.ink,
  },
  thumb: {
    position: "absolute",
    top: 2,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2.5,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  ticks: { flexDirection: "row", justifyContent: "space-between" },
  tick: { fontSize: 12, color: colors.muted },
  tier: { fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  tierName: { fontSize: 12, color: colors.ink },
});
