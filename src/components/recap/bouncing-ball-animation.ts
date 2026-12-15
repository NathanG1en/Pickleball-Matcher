/**
 * Hand-built Lottie animation: a rigid pickleball bouncing off the ground,
 * with a shadow that grows as it lands. 120x120 at 30fps. The loop has three
 * bounces of slightly different heights, drifting a few px side to side, so it
 * doesn't feel mechanical.
 */
const linear = { o: { x: 0.33, y: 0.33 }, i: { x: 0.67, y: 0.67 } };
/** Gravity: speeds up while falling (ease-in quad) and slows while rising (ease-out quad). */
const fall = { o: { x: 0.55, y: 0.085 }, i: { x: 0.68, y: 0.53 } };
const rise = { o: { x: 0.25, y: 0.46 }, i: { x: 0.45, y: 0.94 } };

const GROUND_Y = 106;
const BASE_HEIGHT = 56;
const BASE_FRAMES = 30;

/** Each peak's height above the ground and x position, in px. The loop returns to the first. */
export const BOUNCE_PEAKS: readonly { readonly height: number; readonly x: number }[] = [
  { height: 56, x: 60 },
  { height: 49, x: 63 },
  { height: 60, x: 58 },
];

/** Air time grows with the square root of the drop height, like a real fall. */
const framesFor = (height: number) => Math.round(BASE_FRAMES * Math.sqrt(height / BASE_HEIGHT));

interface BounceKey {
  readonly t: number;
  readonly x: number;
  readonly y: number;
  readonly height: number | null;
}

function buildBounceKeys(): BounceKey[] {
  const keys: BounceKey[] = [];
  let t = 0;
  BOUNCE_PEAKS.forEach((peak, index) => {
    const next = BOUNCE_PEAKS[(index + 1) % BOUNCE_PEAKS.length];
    keys.push({ t, x: peak.x, y: GROUND_Y - peak.height, height: peak.height });
    t += framesFor(peak.height);
    keys.push({ t, x: (peak.x + next.x) / 2, y: GROUND_Y, height: null });
    t += framesFor(next.height);
  });
  const first = BOUNCE_PEAKS[0];
  keys.push({ t, x: first.x, y: GROUND_Y - first.height, height: first.height });
  return keys;
}

const bounceKeys = buildBounceKeys();
export const BOUNCE_LOOP_FRAMES = bounceKeys[bounceKeys.length - 1].t;

const ballGroup = {
  ty: "gr",
  nm: "ball",
  it: [
    { ty: "el", nm: "body", d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [40, 40] } },
    { ty: "fl", nm: "fill", c: { a: 0, k: [0.8, 1, 0, 1] }, o: { a: 0, k: 100 }, r: 1 },
    { ty: "st", nm: "stroke", c: { a: 0, k: [0, 0, 0, 1] }, o: { a: 0, k: 100 }, w: { a: 0, k: 3 }, lc: 2, lj: 2 },
    { ty: "tr", p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
  ],
};

const holeGroup = {
  ty: "gr",
  nm: "holes",
  it: [
    { ty: "el", d: 1, p: { a: 0, k: [-7, -6] }, s: { a: 0, k: [6, 6] } },
    { ty: "el", d: 1, p: { a: 0, k: [6, -8] }, s: { a: 0, k: [6, 6] } },
    { ty: "el", d: 1, p: { a: 0, k: [-2, 6] }, s: { a: 0, k: [6, 6] } },
    { ty: "el", d: 1, p: { a: 0, k: [9, 5] }, s: { a: 0, k: [6, 6] } },
    { ty: "fl", c: { a: 0, k: [0, 0, 0, 1] }, o: { a: 0, k: 100 }, r: 1 },
    { ty: "tr", p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
  ],
};

const ballLayer = {
  ddd: 0,
  ind: 1,
  ty: 4,
  nm: "ball",
  sr: 1,
  ao: 0,
  ip: 0,
  op: BOUNCE_LOOP_FRAMES,
  st: 0,
  bm: 0,
  ks: {
    o: { a: 0, k: 100 },
    r: { a: 0, k: 0 },
    // Anchored at the bottom of the ball, so the position is where it touches the ground.
    a: { a: 0, k: [0, 20, 0] },
    // A rigid ball: it never deforms, and it leaves the ground the instant it lands.
    p: {
      a: 1,
      k: bounceKeys.map((key) => ({
        t: key.t,
        s: [key.x, key.y, 0],
        ...(key.height === null ? rise : fall),
      })),
    },
    s: { a: 0, k: [100, 100, 100] },
  },
  // Holes are listed first so they draw on top of the ball.
  shapes: [holeGroup, ballGroup],
};

const shadowLayer = {
  ddd: 0,
  ind: 2,
  ty: 4,
  nm: "shadow",
  sr: 1,
  ao: 0,
  ip: 0,
  op: BOUNCE_LOOP_FRAMES,
  st: 0,
  bm: 0,
  ks: {
    // The shadow follows the ball sideways. It is darkest and widest on landing, and fainter under higher peaks.
    o: {
      a: 1,
      k: bounceKeys.map((key) => ({
        t: key.t,
        s: [key.height === null ? 30 : Math.round((10 * BASE_HEIGHT) / key.height)],
        ...linear,
      })),
    },
    r: { a: 0, k: 0 },
    a: { a: 0, k: [0, 0, 0] },
    p: {
      a: 1,
      k: bounceKeys.map((key) => ({ t: key.t, s: [key.x, GROUND_Y + 2, 0], ...linear })),
    },
    s: {
      a: 1,
      k: bounceKeys.map((key) => {
        const size = key.height === null ? [110, 100] : [Math.round((50 * BASE_HEIGHT) / key.height), 50];
        return { t: key.t, s: [...size, 100], ...linear };
      }),
    },
  },
  shapes: [
    {
      ty: "gr",
      nm: "shadow",
      it: [
        { ty: "el", d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [44, 8] } },
        { ty: "fl", c: { a: 0, k: [0, 0, 0, 1] }, o: { a: 0, k: 100 }, r: 1 },
        { ty: "tr", p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] }, s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 } },
      ],
    },
  ],
};

export const bouncingBallAnimation = {
  v: "5.7.4",
  fr: 30,
  ip: 0,
  op: BOUNCE_LOOP_FRAMES,
  w: 120,
  h: 120,
  nm: "recap-bouncing-ball",
  ddd: 0,
  assets: [],
  // The first layer draws on top.
  layers: [ballLayer, shadowLayer],
};
