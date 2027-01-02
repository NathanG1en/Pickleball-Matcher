import { useRef } from "react";
import { StyleSheet, View, type LayoutChangeEvent } from "react-native";

import { getSkillTier, type PlayerSkillLevel } from "@relly/core";
import { borders, colors, radii } from "@relly/design-tokens";
import { RellyText } from "@/components/ui";

const SCALE_LABELS = ["2.0", "3.0", "4.0", "5.0", "6.0"] as const;

function snapRating(raw: number): number {
  return Math.min(6, Math.max(2, Math.round(raw / 0.25) * 0.25));
}

/** The skill level that goes with a starting rating, as on the PWA's sign-up forms. */
export function skillLevelFor(rating: number): PlayerSkillLevel {
  return rating < 3 ? "beginner" : rating < 4 ? "intermediate" : "advanced";
}

/** The compact "Starting skill level" slider shared by Sign Up and Finish your profile. */
export function StartingSkillField({
  value,
  onChange,
}: {
  readonly value: number;
  readonly onChange: (rating: number) => void;
}) {
  const trackWidthRef = useRef(1);
  const tier = getSkillTier(value);
  const thumbPercent = ((value - 2) / 4) * 100;

  function handleTrackLayout(event: LayoutChangeEvent) {
    trackWidthRef.current = Math.max(1, event.nativeEvent.layout.width);
  }

  function updateRatingFromX(locationX: number) {
    const ratio = Math.max(0, Math.min(1, locationX / trackWidthRef.current));
    onChange(snapRating(2 + ratio * 4));
  }

  return (
    <View style={styles.skillSection}>
      <View style={styles.skillHeader}>
        <View style={styles.labelRow}>
          <RellyText variant="extrabold" style={styles.skillLabel}>
            STARTING SKILL LEVEL
          </RellyText>
          <RellyText variant="bold" style={styles.asterisk}>
            {" "}*
          </RellyText>
        </View>
        <View style={styles.ratingPill}>
          <RellyText variant="mono" style={styles.ratingPillText}>
            {value.toFixed(2)}
          </RellyText>
        </View>
      </View>

      <View
        style={styles.sliderTouch}
        onLayout={handleTrackLayout}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(e) => updateRatingFromX(e.nativeEvent.locationX)}
        onResponderMove={(e) => updateRatingFromX(e.nativeEvent.locationX)}
      >
        <View style={styles.sliderTrack} />
        <View
          style={[
            styles.sliderThumb,
            { left: `${thumbPercent}%`, marginLeft: -13 },
          ]}
        />
      </View>

      <View style={styles.scaleRow}>
        {SCALE_LABELS.map((mark) => (
          <RellyText key={mark} variant="mono" style={styles.scaleText}>
            {mark}
          </RellyText>
        ))}
      </View>

      <RellyText variant="body" style={styles.tierText}>
        <RellyText variant="extrabold" style={styles.tierBold}>
          {value.toFixed(2)} · {tier.name}
        </RellyText>
        {" — "}
        {tier.shortDescription}
      </RellyText>
    </View>
  );
}

const styles = StyleSheet.create({
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  asterisk: {
    fontSize: 14,
    color: colors.dangerText,
  },
  skillSection: {
    gap: 10,
    marginTop: 4,
  },
  skillHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  skillLabel: {
    fontSize: 13,
    letterSpacing: 0.4,
    color: colors.ink,
  },
  ratingPill: {
    backgroundColor: colors.accent,
    borderWidth: borders.default,
    borderColor: colors.ink,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  ratingPillText: {
    fontSize: 14,
    color: colors.ink,
  },
  sliderTouch: {
    height: 36,
    justifyContent: "center",
    position: "relative",
  },
  sliderTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.ink,
  },
  sliderThumb: {
    position: "absolute",
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.accent,
    borderWidth: 2.5,
    borderColor: colors.ink,
  },
  scaleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  scaleText: {
    fontSize: 12,
    color: colors.mutedStrong,
  },
  tierText: {
    fontSize: 13,
    lineHeight: 19,
    color: colors.mutedStrong,
  },
  tierBold: {
    fontSize: 13,
    color: colors.ink,
  },
});
