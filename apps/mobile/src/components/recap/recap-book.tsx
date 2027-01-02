import * as Haptics from "expo-haptics";
import { useEffect, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, StyleSheet, useWindowDimensions, View, type GestureResponderEvent } from "react-native";

import { getRecapLeafState, getRecapTapDirection, isRecapLeafVisible, RECAP_FLIP_DURATION_MS } from "@relly/core/recap/book";
import type { PlayerRecapData } from "@relly/core/recap/pages";
import { colors } from "@relly/design-tokens";
import { PauseIcon, PlayIcon, RellyText } from "@/components/ui";
import { hardShadow } from "@/lib/hard-shadow";
import { RecapChapter } from "./recap-chapters";
import { RecapCover } from "./recap-cover";
import { NATIVE_DRIVER, RecapMotionContext } from "./recap-motion";
import { MonoText, POSTER_INSET, PosterUnitContext } from "./recap-poster";
import { useRecapReader } from "./use-recap-reader";

const MAX_WIDTH = 416;
const PAGE_MARGIN = 16;
const FLIP_EASING = Easing.bezier(0.45, 0, 0.2, 1);
const POP_EASING = Easing.bezier(0.2, 1.3, 0.4, 1);

/** One sheet of the book. It swings over on its left edge once the reader turns past it. */
function Leaf({ flipped, visible, current, zIndex, reduced, children }: {
  readonly flipped: boolean;
  readonly visible: boolean;
  readonly current: boolean;
  readonly zIndex: number;
  readonly reduced: boolean;
  readonly children: ReactNode;
}) {
  const [turn] = useState(() => new Animated.Value(flipped ? 1 : 0));

  useEffect(() => {
    const toValue = flipped ? 1 : 0;
    if (reduced) {
      turn.setValue(toValue);
      return;
    }
    const animation = Animated.timing(turn, { toValue, duration: RECAP_FLIP_DURATION_MS, easing: FLIP_EASING, useNativeDriver: NATIVE_DRIVER });
    animation.start();
    return () => animation.stop();
  }, [flipped, reduced, turn]);

  return (
    <Animated.View
      pointerEvents={current ? "auto" : "none"}
      aria-hidden={!current}
      accessibilityElementsHidden={!current}
      importantForAccessibility={current ? "auto" : "no-hide-descendants"}
      style={[
        StyleSheet.absoluteFill,
        styles.leaf,
        {
          zIndex,
          opacity: visible ? 1 : 0,
          transform: [
            { perspective: 1600 },
            { rotateY: turn.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-180deg"] }) },
          ],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

function NavButton({ label, primary = false, disabled, onPress }: { readonly label: string; readonly primary?: boolean; readonly disabled: boolean; readonly onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}>
      {({ pressed }) => (
        <View
          style={[
            styles.navButton,
            {
              backgroundColor: primary ? colors.accent : colors.white,
              opacity: disabled ? 0.4 : 1,
              boxShadow: disabled || pressed ? undefined : hardShadow(2),
              transform: [{ translateX: pressed ? 2 : 0 }, { translateY: pressed ? 2 : 0 }],
            },
          ]}
        >
          <RellyText variant="bold" style={styles.navLabel}>{label}</RellyText>
        </View>
      )}
    </Pressable>
  );
}

/** The season as a book: tap a side to turn, hold to pause, or let it turn itself. */
export function RecapBook({ recap, reduced }: { readonly recap: PlayerRecapData; readonly reduced: boolean }) {
  const window = useWindowDimensions();
  const width = Math.min(MAX_WIDTH, window.width - PAGE_MARGIN * 2);
  const height = Math.max(576, Math.min(688, window.height - 240));
  const pageCount = recap.pages.length + 1;
  const reader = useRecapReader({ pageCount, reduced });
  const { current, lastIndex, activeFlips } = reader;
  const [pop] = useState(() => new Animated.Value(reduced ? 1 : 0));

  useEffect(() => {
    if (reduced) {
      pop.setValue(1);
      return;
    }
    const animation = Animated.timing(pop, { toValue: 1, duration: 900, easing: POP_EASING, useNativeDriver: NATIVE_DRIVER });
    animation.start();
    return () => animation.stop();
  }, [pop, reduced]);

  const turnTo = (index: number) => {
    void Haptics.selectionAsync();
    reader.turnTo(index);
  };
  const tapPage = (event: GestureResponderEvent) => {
    if (!reader.wasTap()) return;
    const left = (window.width - width) / 2;
    const step = getRecapTapDirection(event.nativeEvent.pageX, left, width) === "back" ? -1 : 1;
    const target = current + step;
    if (target >= 0 && target <= lastIndex) turnTo(target);
  };

  const popTrack = (from: number, to: number) => pop.interpolate({ inputRange: [0, 1], outputRange: [from, to] });
  const popTurn = (from: number) => pop.interpolate({ inputRange: [0, 1], outputRange: [`${from}deg`, "0deg"] });

  return (
    <View style={[styles.reader, { width }]}>
      <View style={styles.topRow}>
        <View style={styles.segments} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
          {Array.from({ length: pageCount }, (_, index) => (
            <View key={index} style={styles.segment}>
              {index <= current ? (
                <Animated.View style={[styles.segmentFill, { transform: [{ scaleX: index === current ? reader.progress : 1 }] }]} />
              ) : null}
            </View>
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={reader.pausedByButton ? "Resume auto page turn" : "Pause auto page turn"}
          onPress={reader.togglePause}
        >
          {({ pressed }) => (
            <View
              style={[
                styles.pause,
                {
                  boxShadow: pressed ? undefined : hardShadow(2),
                  transform: [{ translateX: pressed ? 2 : 0 }, { translateY: pressed ? 2 : 0 }],
                },
              ]}
            >
              {reader.pausedByButton ? <PlayIcon size={14} /> : <PauseIcon size={14} />}
            </View>
          )}
        </Pressable>
      </View>

      <PosterUnitContext value={(width - POSTER_INSET * 2) / 100}>
        <Animated.View
          style={[
            { height, opacity: pop.interpolate({ inputRange: [0, 0.55, 1], outputRange: [0, 1, 1], extrapolate: "clamp" }) },
            reduced
              ? null
              : {
                  transform: [
                    { perspective: 1600 },
                    { translateY: popTrack(60, 0) },
                    { scale: popTrack(0.35, 1) },
                    { rotateX: popTurn(55) },
                    { rotateZ: popTurn(-8) },
                  ],
                },
          ]}
        >
          {/* Not one accessible element, so a screen reader can reach the page's own text. */}
          <Pressable accessible={false} style={styles.flex} onPressIn={reader.hold} onPressOut={reader.release} onPress={tapPage}>
            {Array.from({ length: pageCount }, (_, index) => {
              const visible = isRecapLeafVisible(index, current, activeFlips);
              // Only nearby pages are mounted. The rest would draw charts nobody can see.
              if (!visible && Math.abs(index - current) > 1) return null;
              const active = index === current;
              const page = recap.pages[index - 1];
              return (
                <Leaf key={page?.key ?? "cover"} {...getRecapLeafState(index, current, pageCount)} visible={visible} current={active} reduced={reduced}>
                  <RecapMotionContext value={{ active, paused: reader.paused, reduced }}>
                    {page ? <RecapChapter page={page} pageNumber={index} /> : <RecapCover year={recap.year} playerName={recap.playerName} />}
                  </RecapMotionContext>
                </Leaf>
              );
            })}
          </Pressable>
        </Animated.View>
      </PosterUnitContext>

      <View style={styles.nav}>
        <NavButton label="Back" disabled={current === 0} onPress={() => turnTo(current - 1)} />
        <View accessibilityLiveRegion="polite">
          <MonoText size={12} style={styles.pageLabel}>{current === 0 ? "Cover" : `Page ${current} of ${lastIndex}`}</MonoText>
        </View>
        <NavButton label={current === 0 ? "Open" : "Next"} primary disabled={current === lastIndex} onPress={() => turnTo(current + 1)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  reader: { alignSelf: "center", gap: 16 },
  topRow: { flexDirection: "row", alignItems: "center", gap: 10 },
  segments: { flex: 1, flexDirection: "row", gap: 6 },
  segment: { flex: 1, height: 10, overflow: "hidden", borderWidth: 2, borderColor: colors.ink, borderRadius: 999, backgroundColor: colors.white },
  segmentFill: { flex: 1, backgroundColor: colors.ink, transformOrigin: "left center" },
  pause: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  leaf: { transformOrigin: "left center", backfaceVisibility: "hidden" },
  nav: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 12 },
  navButton: { minHeight: 44, borderRadius: 12, borderWidth: 2, borderColor: colors.ink, paddingHorizontal: 16, justifyContent: "center" },
  navLabel: { fontSize: 14, lineHeight: 20, color: colors.ink },
  pageLabel: { textTransform: "uppercase", color: colors.mutedStrong },
});
