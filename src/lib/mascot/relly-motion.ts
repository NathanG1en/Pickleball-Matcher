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

export function getRellySvgPath(pose: RellyPose): string {
  return `/mascot-svg/${pose}.svg`;
}

export function getRellyLottiePath(pose: RellyPose): string {
  return `/mascot-lottie/${pose}.lottie`;
}
