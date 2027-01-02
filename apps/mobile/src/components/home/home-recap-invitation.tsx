import LottieView, { type AnimationObject } from "lottie-react-native";
import { useEffect, useRef, useState } from "react";
import { Animated, Easing, Modal, Pressable, StyleSheet, useWindowDimensions, View } from "react-native";

import {
  evaluatePortalCardMotion,
  PORTAL_SLAM_FPS,
  PORTAL_SLAM_TOTAL_FRAMES,
  portalSlamBurstAnimation,
  type PortalCardMotion,
} from "@relly/core/recap/portal-slam-animation";
import { colors, radii } from "@relly/design-tokens";
import { RecapBall } from "@/components/recap/recap-ball";
import { NATIVE_DRIVER } from "@/components/recap/recap-motion";
import { DashedRule } from "@/components/recap/recap-poster";
import { RellyMascot, RellyText } from "@/components/ui";

const SLAM_MS = (PORTAL_SLAM_TOTAL_FRAMES / PORTAL_SLAM_FPS) * 1000;
const OPEN_MS = 180;
const CLOSE_MS = 220;
const FRAMES = Array.from({ length: PORTAL_SLAM_TOTAL_FRAMES + 1 }, (_, frame) => frame);
const POSES = FRAMES.map(evaluatePortalCardMotion);

/**
 * The recap invitation over Home. The card slams in from the top left; opening it lifts it away
 * and closing it drops it. Reduce Motion shows and hides it at once.
 */
export function HomeRecapInvitation({ year, playerName, reduced, onOpen, onClose }: {
  readonly year: number;
  readonly playerName: string;
  readonly reduced: boolean;
  readonly onOpen: () => void;
  readonly onClose: () => void;
}) {
  const window = useWindowDimensions();
  const [slam] = useState(() => new Animated.Value(reduced ? PORTAL_SLAM_TOTAL_FRAMES : 0));
  const [exit] = useState(() => new Animated.Value(0));
  const [leaving, setLeaving] = useState<"open" | "close" | null>(null);
  const left = useRef(false);

  useEffect(() => {
    if (reduced) return;
    const animation = Animated.timing(slam, {
      toValue: PORTAL_SLAM_TOTAL_FRAMES,
      duration: SLAM_MS,
      easing: Easing.linear,
      useNativeDriver: NATIVE_DRIVER,
    });
    animation.start();
    return () => animation.stop();
  }, [reduced, slam]);

  function leave(how: "open" | "close") {
    if (left.current) return;
    left.current = true;
    const done = how === "open" ? onOpen : onClose;
    if (reduced) {
      done();
      return;
    }
    setLeaving(how);
    Animated.timing(exit, {
      toValue: 1,
      duration: how === "open" ? OPEN_MS : CLOSE_MS,
      easing: Easing.bezier(0.23, 1, 0.32, 1),
      useNativeDriver: NATIVE_DRIVER,
    }).start(done);
  }

  const track = (read: (pose: PortalCardMotion) => number) =>
    slam.interpolate({ inputRange: FRAMES, outputRange: POSES.map(read) });
  const fade = exit.interpolate({ inputRange: [0, 1], outputRange: [1, 0] });

  return (
    <Modal transparent visible animationType="none" statusBarTranslucent onRequestClose={() => leave("close")}>
      <Animated.View style={[StyleSheet.absoluteFill, styles.shade, { opacity: fade }]} />
      <View style={styles.overlay}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={() => leave("close")} />
        <View style={styles.frame} pointerEvents="box-none">
          {reduced ? null : (
            <Animated.View style={[styles.burst, { opacity: fade }]} pointerEvents="none">
              <LottieView source={portalSlamBurstAnimation as unknown as AnimationObject} autoPlay loop={false} style={styles.burstArt} />
            </Animated.View>
          )}
          <Animated.View
            style={{
              opacity: fade,
              transform: [
                { translateY: exit.interpolate({ inputRange: [0, 1], outputRange: [0, leaving === "close" ? 10 : 0] }) },
                { scale: exit.interpolate({ inputRange: [0, 1], outputRange: [1, leaving === "close" ? 0.95 : 1.04] }) },
              ],
            }}
          >
            <Animated.View
              accessibilityViewIsModal
              style={[
                styles.card,
                {
                  opacity: track((pose) => pose.opacity),
                  transform: [
                    { translateX: track((pose) => (pose.xVw / 100) * window.width + pose.xPx) },
                    { translateY: track((pose) => (pose.yVh / 100) * window.height + pose.yPx) },
                    { scaleX: track((pose) => pose.scaleX) },
                    { scaleY: track((pose) => pose.scaleY) },
                    { rotate: slam.interpolate({ inputRange: FRAMES, outputRange: POSES.map((pose) => `${pose.rotateDeg}deg`) }) },
                  ],
                },
              ]}
            >
              <View style={styles.mascot}><RellyMascot pose="peek" size="md" hideExclamation /></View>
              <RellyText variant="display" accessibilityRole="header" style={styles.title}>{"PICKLEBALL\nRECAP"}</RellyText>
              <View style={styles.season}>
                <View style={styles.net}><DashedRule opacity={0.2} /></View>
                <RecapBall size={56} still={reduced} />
                <RellyText variant="display" style={styles.year}>{year}</RellyText>
                <RellyText variant="bold" style={styles.ready}>{`${playerName}'s season is ready.`}</RellyText>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Open your ${year} recap`} onPress={() => leave("open")}>
                {({ pressed }) => (
                  <View style={[styles.open, { transform: [{ translateX: pressed ? 2 : 0 }, { translateY: pressed ? 2 : 0 }], boxShadow: pressed ? undefined : OPEN_SHADOW }]}>
                    <RellyText variant="display" style={styles.openText}>{`OPEN YOUR ${year} RECAP →`}</RellyText>
                  </View>
                )}
              </Pressable>
              <Pressable accessibilityRole="button" onPress={() => leave("close")} style={styles.close}>
                <RellyText variant="bold" style={styles.closeText}>Go to Home</RellyText>
              </Pressable>
            </Animated.View>
          </Animated.View>
        </View>
      </View>
    </Modal>
  );
}

/** Softer than `hardShadow`, which would vanish under a black button. */
const OPEN_SHADOW = "3px 3px 0px rgba(0, 0, 0, 0.3)";

const styles = StyleSheet.create({
  shade: { backgroundColor: "rgba(0, 0, 0, 0.14)" },
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", padding: 16 },
  frame: { width: "100%", maxWidth: 448 },
  burst: { position: "absolute", top: -64, bottom: -64, left: -64, right: -64, alignItems: "center", justifyContent: "center" },
  burstArt: { width: "100%", height: "100%" },
  card: { borderRadius: radii.sheet, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.accent, padding: 24, alignItems: "stretch" },
  mascot: { position: "absolute", top: -89, right: 20, zIndex: 1 },
  title: { fontSize: 48, lineHeight: 45.6, marginVertical: -1.5, textAlign: "center", color: colors.ink },
  season: {
    alignItems: "center",
    overflow: "hidden",
    marginVertical: 20,
    paddingHorizontal: 20,
    paddingVertical: 24,
    borderRadius: 16,
    borderWidth: 2.5,
    borderColor: colors.ink,
    backgroundColor: colors.surface,
  },
  net: { position: "absolute", left: 0, right: 0, top: "50%", marginTop: -1 },
  year: { fontSize: 60, lineHeight: 60, marginTop: 4, color: colors.ink },
  ready: { fontSize: 14, lineHeight: 20, marginTop: 12, textAlign: "center", color: colors.ink },
  open: { alignItems: "center", borderRadius: 16, backgroundColor: colors.ink, paddingHorizontal: 26, paddingVertical: 18 },
  openText: { fontSize: 20, lineHeight: 28, color: colors.accent },
  close: { alignSelf: "center", minHeight: 44, marginTop: 12, paddingHorizontal: 16, justifyContent: "center" },
  closeText: { fontSize: 14, lineHeight: 20, textDecorationLine: "underline", color: colors.ink },
});
