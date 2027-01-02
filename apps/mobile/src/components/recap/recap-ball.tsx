import LottieView, { type AnimationObject } from "lottie-react-native";

import { bouncingBallAnimation } from "@relly/core/recap/bouncing-ball-animation";

/** The bouncing pickleball on the cover and the invitation. It holds still under Reduce Motion. */
export function RecapBall({ size, still }: { readonly size: number; readonly still: boolean }) {
  return (
    <LottieView
      source={bouncingBallAnimation as unknown as AnimationObject}
      autoPlay={!still}
      loop={!still}
      style={{ width: size, height: size }}
    />
  );
}
