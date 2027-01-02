import LottieView, { type AnimationObject } from "lottie-react-native";
import { View } from "react-native";
import { SvgXml } from "react-native-svg";

import { RELLY_MASCOT_SVGS, type RellyPose as SvgPose } from "@/assets/mascot-svgs";

export type RellyPose =
  | "wave"
  | "running"
  | "confused"
  | "celebrate"
  | "peek"
  | "short"
  | "sad"
  | "training"
  | "hyped"
  | "tired";

export type RellySize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE_PX: Record<RellySize, number> = {
  xs: 40,
  sm: 64,
  md: 96,
  lg: 132,
  xl: 176,
};

const RELLY_LOTTIE: Record<RellyPose, AnimationObject> = {
  wave: require("@/assets/mascot-lottie/wave.json") as AnimationObject,
  running: require("@/assets/mascot-lottie/running.json") as AnimationObject,
  confused: require("@/assets/mascot-lottie/confused.json") as AnimationObject,
  celebrate: require("@/assets/mascot-lottie/celebrate.json") as AnimationObject,
  peek: require("@/assets/mascot-lottie/peek.json") as AnimationObject,
  short: require("@/assets/mascot-lottie/short.json") as AnimationObject,
  sad: require("@/assets/mascot-lottie/sad.json") as AnimationObject,
  training: require("@/assets/mascot-lottie/training.json") as AnimationObject,
  hyped: require("@/assets/mascot-lottie/hyped.json") as AnimationObject,
  tired: require("@/assets/mascot-lottie/tired.json") as AnimationObject,
};

/**
 * Renders the animated Relly mascot using the exact Lottie animations from
 * `apps/web/public/mascot-lottie/` via `lottie-react-native`, with an optional
 * static SVG mode (`animated={false}`).
 */
export function RellyMascot({
  pose,
  size = "sm",
  animated = true,
  loop = true,
}: {
  readonly pose: RellyPose;
  readonly size?: RellySize | number;
  readonly animated?: boolean;
  readonly loop?: boolean;
}) {
  const px = typeof size === "number" ? size : SIZE_PX[size];

  if (!animated && pose in RELLY_MASCOT_SVGS) {
    return (
      <View style={{ width: px, height: px }} accessibilityElementsHidden>
        <SvgXml xml={RELLY_MASCOT_SVGS[pose as SvgPose]} width={px} height={px} />
      </View>
    );
  }

  return (
    <View style={{ width: px, height: px }} accessibilityElementsHidden>
      <LottieView
        source={RELLY_LOTTIE[pose]}
        autoPlay
        loop={loop}
        style={{ width: px, height: px }}
      />
    </View>
  );
}
