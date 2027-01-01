export type RellyPose =
  | "short"
  | "wave"
  | "peek"
  | "celebrate"
  | "hyped"
  | "training"
  | "tired"
  | "sad"
  | "running"
  | "confused";

export type RellyPlaybackMode = "once" | "loop" | "hover";

const PLAYBACK_MODE_BY_POSE: Record<RellyPose, RellyPlaybackMode> = {
  short: "hover",
  wave: "once",
  peek: "once",
  celebrate: "once",
  hyped: "once",
  running: "loop",
  training: "loop",
  confused: "loop",
  tired: "loop",
  sad: "loop",
};

export function getRellyPlaybackMode(pose: RellyPose): RellyPlaybackMode {
  return PLAYBACK_MODE_BY_POSE[pose];
}

/** The peek settles above the edge after its entrance. */
export function getRellyHoverRestFrame(pose: RellyPose): number {
  return pose === "peek" ? 21 : 0;
}

export function getRellySvgPath(pose: RellyPose): string {
  return `/mascot-svg/${pose}.svg`;
}

export function getRellyLottiePath(pose: RellyPose): string {
  return `/mascot-lottie/${pose}.lottie`;
}

/** Remove the optional accent without changing the cached animation. */
export function withoutRellyExclamation(animation: Record<string, unknown>): Record<string, unknown> {
  const copy = structuredClone(animation);
  if (Array.isArray(copy.layers)) {
    copy.layers = copy.layers.filter((layer: { nm?: string }) => layer.nm !== "Exclamation");
  }
  return copy;
}
