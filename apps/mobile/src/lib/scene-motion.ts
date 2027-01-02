/** A point in a scene: when (0 to 1), the value there, and how it leaves for the next point. */
export type SceneStep = readonly [at: number, value: number, ease?: (t: number) => number];

const linear = (t: number) => t;
/** Rising against gravity, falling with it, and rolling to a stop (`moments.css`). */
export const up = (t: number) => 1 - (1 - t) ** 2;
export const down = (t: number) => t ** 2;
export const roll = (t: number) => 1 - (1 - t) ** 3;
export const swing = (t: number) => (t < 0.5 ? 2 * t ** 2 : 1 - 2 * (1 - t) ** 2);

/** The value of `steps` at `time`, held before the first step and after the last. */
export function sceneValue(steps: readonly SceneStep[], time: number): number {
  const next = steps.findIndex(([at]) => at > time);
  if (next === -1) return steps[steps.length - 1][1];
  if (next === 0) return steps[0][1];
  const [from, start, ease = linear] = steps[next - 1];
  const [to, end] = steps[next];
  return start + (end - start) * ease((time - from) / (to - from));
}

const SAMPLES = 120;

/** Ranges for `Animated.interpolate`, which only draws straight lines, close enough to read as curves. */
export function sampleScene(valueAt: (time: number) => number): { inputRange: number[]; outputRange: number[] } {
  const inputRange = Array.from({ length: SAMPLES + 1 }, (_, index) => index / SAMPLES);
  return { inputRange, outputRange: inputRange.map(valueAt) };
}

/** How far up the ball is, and how far across, through the six shots of a dink rally. */
export const RALLY_MS = 4_500;
const SHOT_MS = 700;
const SHOTS = 6;

export function rallyBall(time: number): { x: number; y: number } {
  const ms = time * RALLY_MS;
  const hitUntil = SHOTS * SHOT_MS;
  const drop = sceneValue([[0, 0], [0.02, -14], [0.933, -14, down], [1, 0]], time);
  if (ms >= hitUntil) return { x: 0, y: drop };
  const shot = Math.floor(ms / SHOT_MS);
  const through = (ms % SHOT_MS) / SHOT_MS;
  return {
    x: 78 * (shot % 2 === 0 ? through : 1 - through),
    y: drop + sceneValue([[0, 0, up], [0.5, -24, down], [1, 0]], through),
  };
}

/** A paddle's tilt in degrees, leaning into each of its three shots. The right one starts a shot later. */
export function rallyPaddle(side: "left" | "right", time: number): number {
  const ms = time * RALLY_MS - (side === "right" ? SHOT_MS : 0);
  if (ms < 0 || time >= 1 || ms >= SHOTS * SHOT_MS) return 0;
  const through = (ms % (2 * SHOT_MS)) / (2 * SHOT_MS);
  const tilt = sceneValue([[0, 9, up], [0.25, 0, up], [0.85, -7, up], [1, 9]], through);
  return side === "left" ? tilt : -tilt;
}
