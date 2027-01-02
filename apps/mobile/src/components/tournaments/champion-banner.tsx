import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from "react-native";
import Svg, { Circle, G, Path, Rect } from "react-native-svg";

import { borders, colors, radii } from "@relly/design-tokens";
import { RellyText } from "@/components/ui";
import { shared } from "./styles";

const AnimatedPath = Animated.createAnimatedComponent(Path);
const CHAMPION_PATH = "M8 42H40V49H72V32H112";
/** 32 + 7 + 32 + 17 + 40: the length of `CHAMPION_PATH`. */
const PATH_LENGTH = 128;

/** Champions whose path has already played since the app opened. */
const played = new Set<string>();

/** Names a division's winner and draws their line through the bracket, once per visit and on tap. */
export function ChampionBanner({
  divisionLabel,
  name,
  onceKey,
}: {
  readonly divisionLabel: string;
  readonly name: string;
  readonly onceKey: string;
}) {
  const [progress] = useState(() => new Animated.Value(1));

  async function play() {
    if (await AccessibilityInfo.isReduceMotionEnabled()) return;
    progress.setValue(0);
    Animated.timing(progress, {
      toValue: 1,
      duration: 1_600,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();
  }
  const playRef = useRef(play);

  useEffect(() => {
    if (played.has(onceKey)) return;
    played.add(onceKey);
    void playRef.current();
  }, [onceKey]);

  return (
    <View style={[shared.heavyCard, styles.banner]}>
      <Pressable onPress={() => void play()} accessibilityRole="button" accessibilityLabel="Replay champion's path">
        <View style={styles.art}>
          <Svg width={172} height={64} viewBox="0 0 172 64" fill="none">
            <Path d="M8 8h32v14H8M8 42h32v14H8M40 15h32v34H40M72 32h36" stroke={colors.ink} strokeWidth={1.5} opacity={0.45} />
            <AnimatedPath
              d={CHAMPION_PATH}
              stroke={colors.ink}
              strokeWidth={4}
              strokeLinejoin="round"
              strokeDasharray={[PATH_LENGTH, PATH_LENGTH]}
              strokeDashoffset={progress.interpolate({
                inputRange: [0, 0.7, 1],
                outputRange: [PATH_LENGTH, 0, 0],
              })}
            />
          </Svg>
          <Animated.View
            style={[
              styles.trophy,
              {
                transform: [
                  { scale: progress.interpolate({ inputRange: [0, 0.68, 0.8, 0.9, 1], outputRange: [1, 1, 1.12, 1, 1] }) },
                  {
                    rotate: progress.interpolate({
                      inputRange: [0, 0.68, 0.8, 0.9, 1],
                      outputRange: ["0deg", "0deg", "-5deg", "3deg", "0deg"],
                    }),
                  },
                ],
              },
            ]}
          >
            <Svg width={52} height={52} viewBox="0 0 52 52" fill="none">
              <Circle cx={26} cy={26} r={25} fill={colors.white} stroke={colors.ink} strokeWidth={2} />
              <G transform="translate(10 10) scale(1.3333)" stroke={colors.ink} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <Path d="M7 2h10v6a5 5 0 0 1-10 0Z" />
                <Path d="M7 4H3v1a4 4 0 0 0 4.4 4M17 4h4v1a4 4 0 0 1-4.4 4M12 13v4" />
                <Rect x={7} y={17} width={10} height={5} rx={1} />
              </G>
            </Svg>
          </Animated.View>
        </View>
      </Pressable>
      <RellyText variant="display" accessibilityRole="header" style={styles.title}>
        {`${divisionLabel} Champion`.toUpperCase()}
      </RellyText>
      <View style={styles.nameBox}>
        <RellyText variant="display" style={styles.name}>
          {name}
        </RellyText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    alignItems: "center",
    gap: 8,
    padding: 24,
    borderRadius: radii.sheet,
    backgroundColor: colors.accent,
  },
  art: { width: 172, height: 64 },
  trophy: { position: "absolute", left: 114, top: 6 },
  title: { fontSize: 24, lineHeight: 32, textAlign: "center", color: colors.ink },
  nameBox: {
    paddingHorizontal: 20,
    paddingVertical: 8,
    borderRadius: radii.card,
    borderWidth: borders.default,
    borderColor: colors.ink,
    backgroundColor: colors.white,
  },
  name: { fontSize: 30, lineHeight: 36, textAlign: "center", color: colors.ink },
});
