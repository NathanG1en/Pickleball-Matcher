/**
 * The two-ball rally on the "Your Year" page, in the PWA's 300x84 drawing units. One cycle is a
 * hit from the left, a bounce, a return and a bounce. Values come from `globals.css`.
 */
export const RALLY_CYCLE_MS = 2400;
export const RALLY_HINT_MS = 400;

type Key = readonly [at: number, x: number, y: number];

const DEEP: readonly Key[] = [
  [0, 24, 45], [0.15, 123, 8], [0.3, 222, 73], [0.5, 276, 45], [0.65, 177, 8], [0.8, 78, 73], [1, 24, 45],
];
const DINK: readonly Key[] = [
  [0, 24, 45], [0.16, 112, 28], [0.32, 200, 73], [0.5, 276, 45], [0.66, 188, 28], [0.82, 100, 73], [1, 24, 45],
];

/** Where a ball is at a point in its cycle. It slows as it rises and speeds up as it falls. */
export function rallyBall(shot: "deep" | "dink", cycle: number): { x: number; y: number } {
  const keys = shot === "deep" ? DEEP : DINK;
  const at = cycle - Math.floor(cycle);
  const next = Math.max(1, keys.findIndex(([keyAt]) => keyAt >= at));
  const [fromAt, fromX, fromY] = keys[next - 1]!;
  const [toAt, toX, toY] = keys[next]!;
  const t = (at - fromAt) / (toAt - fromAt);
  const eased = toY > fromY ? t ** 3 : 1 - (1 - t) ** 3;
  return { x: fromX + (toX - fromX) * t, y: fromY + (toY - fromY) * eased };
}

/** The left paddle's angle at a point in its swing. The right paddle mirrors it. */
export function rallySwing(swing: number): number {
  const at = swing - Math.floor(swing);
  const keys = [[0, 16], [0.3, 0], [0.8, -14], [1, 16]] as const;
  const next = Math.max(1, keys.findIndex(([keyAt]) => keyAt >= at));
  const [fromAt, from] = keys[next - 1]!;
  const [toAt, to] = keys[next]!;
  const t = (at - fromAt) / (toAt - fromAt);
  return from + (to - from) * t * t * (3 - 2 * t);
}
