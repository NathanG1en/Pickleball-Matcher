import { View } from "react-native";
import { SvgXml } from "react-native-svg";

import { RELLY_MASCOT_SVGS, type RellyPose } from "@/assets/mascot-svgs";

export type { RellyPose };
export type RellySize = "xs" | "sm" | "md" | "lg" | "xl";

const SIZE_PX: Record<RellySize, number> = {
  xs: 40,
  sm: 64,
  md: 96,
  lg: 132,
  xl: 176,
};

/**
 * Renders the exact Relly relish-jar mascot SVG from `apps/web/public/mascot-svg/`.
 */
export function RellyMascot({
  pose,
  size = "sm",
}: {
  readonly pose: RellyPose;
  readonly size?: RellySize | number;
}) {
  const px = typeof size === "number" ? size : SIZE_PX[size];
  return (
    <View style={{ width: px, height: px }} accessibilityElementsHidden>
      <SvgXml xml={RELLY_MASCOT_SVGS[pose]} width={px} height={px} />
    </View>
  );
}
