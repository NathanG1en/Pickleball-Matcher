import { useRef } from "react";
import { Pressable, StyleSheet, View, type GestureResponderEvent } from "react-native";

import { getSkillTier } from "@relly/core";
import { borders, colors, radii } from "@relly/design-tokens";
import { RellyText } from "./relly-text";

const MIN = 2;
const MAX = 6;
const STEP = 0.25;
const INSET = 10;
const clamp = (value: number) => Math.min(MAX, Math.max(MIN, value));

export interface RatingSliderProps {
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
}

/** DUPR slider matching the compact `RatingSlider` on web: drag it, or tap a point or a number. */
export function RatingSlider({ label, value, onChange }: RatingSliderProps) {
  const width = useRef(0);
  const grab = useRef({ x: 0, pageX: 0, pageY: 0 });

  /** How far the finger has gone since it touched the slider. */
  const travelled = ({ nativeEvent }: GestureResponderEvent) => ({
    dx: nativeEvent.pageX - grab.current.pageX,
    dy: nativeEvent.pageY - grab.current.pageY,
  });
  function moveBy(dx: number) {
    const track = width.current - INSET * 2;
    if (track <= 0) return;
    const raw = MIN + ((grab.current.x + dx - INSET) / track) * (MAX - MIN);
    onChange(clamp(Math.round(raw / STEP) * STEP));
  }

  const ratio = (value - MIN) / (MAX - MIN);
  const tier = getSkillTier(value);

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <RellyText variant="extrabold" style={styles.label}>
          {label.toUpperCase()}
        </RellyText>
        <View style={styles.valuePill}>
          <RellyText variant="mono" style={styles.value}>
            {value.toFixed(2)}
          </RellyText>
        </View>
      </View>

      <View
        onStartShouldSetResponder={() => true}
        onResponderGrant={({ nativeEvent }) => {
          grab.current = { x: nativeEvent.locationX, pageX: nativeEvent.pageX, pageY: nativeEvent.pageY };
        }}
        onResponderMove={(event) => {
          const { dx, dy } = travelled(event);
          if (Math.abs(dx) > Math.abs(dy)) moveBy(dx);
        }}
        onResponderRelease={(event) => {
          const { dx, dy } = travelled(event);
          if (Math.abs(dx) >= Math.abs(dy)) moveBy(dx);
        }}
        // Vertical drags are handed over to scroll the page.
        onResponderTerminationRequest={(event) => {
          const { dx, dy } = travelled(event);
          return Math.abs(dy) > Math.abs(dx);
        }}
        style={styles.touchArea}
        onLayout={(event) => {
          width.current = event.nativeEvent.layout.width;
        }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: `${value.toFixed(2)}, ${tier.name}` }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) =>
          onChange(clamp(value + (nativeEvent.actionName === "increment" ? STEP : -STEP)))
        }
      >
        <View pointerEvents="none" style={styles.track} />
        <View pointerEvents="none" style={styles.thumbRail}>
          <View style={[styles.thumb, { left: `${ratio * 100}%` }]} />
        </View>
      </View>

      <View style={styles.ticks}>
        {[2, 3, 4, 5, 6].map((tick) => (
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

      <RellyText style={styles.info}>
        <RellyText variant="extrabold" style={styles.infoStrong}>
          {value.toFixed(2)} · {tier.name}
        </RellyText>
        {"  —  "}
        {tier.shortDescription}
      </RellyText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: 6 },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  label: { fontSize: 12, letterSpacing: 0.3, color: colors.ink },
  valuePill: {
    borderRadius: radii.pill,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
    paddingHorizontal: 10,
    paddingVertical: 2,
  },
  value: { fontSize: 12, color: colors.ink },
  touchArea: { height: 32, justifyContent: "center" },
  track: { height: 8, marginHorizontal: 8, borderRadius: radii.pill, backgroundColor: colors.ink },
  thumbRail: { position: "absolute", top: 4, left: INSET, right: INSET, height: 24 },
  thumb: {
    position: "absolute",
    width: 24,
    height: 24,
    marginLeft: -12,
    borderRadius: radii.pill,
    borderWidth: 2.5,
    borderColor: colors.ink,
    backgroundColor: colors.accent,
  },
  ticks: { flexDirection: "row", justifyContent: "space-between" },
  tick: { fontSize: 12, color: colors.muted },
  info: { marginTop: 14, fontSize: 12, lineHeight: 17, color: colors.mutedStrong },
  infoStrong: { fontSize: 12, color: colors.ink },
});
