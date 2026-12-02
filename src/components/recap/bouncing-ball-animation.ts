/**
 * Hand-built Lottie animation: a pickleball that drops, squashes on the
 * ground and bounces back up, with a shadow that grows as it lands. 120x120, 30fps, 2s loop.
 */
const linear = { o: { x: 0.33, y: 0.33 }, i: { x: 0.67, y: 0.67 } };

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
  op: 60,
  st: 0,
  bm: 0,
  ks: {
    o: { a: 0, k: 100 },
    r: { a: 0, k: 0 },
    // Anchored at the bottom of the ball so the squash stays on the ground.
    a: { a: 0, k: [0, 20, 0] },
    p: {
      a: 1,
      k: [
        // Falls with gravity, rests on the ground for the squash, then rises and slows.
        { t: 0, s: [60, 50, 0], o: { x: 0.5, y: 0 }, i: { x: 1, y: 1 } },
        { t: 26, s: [60, 106, 0], ...linear },
        { t: 30, s: [60, 106, 0], o: { x: 0, y: 0 }, i: { x: 0.5, y: 1 } },
        { t: 60, s: [60, 50, 0] },
      ],
    },
    s: {
      a: 1,
      k: [
        { t: 0, s: [100, 100, 100], ...linear },
        { t: 22, s: [92, 108, 100], ...linear },
        { t: 27, s: [120, 80, 100], ...linear },
        { t: 32, s: [100, 100, 100], ...linear },
        { t: 60, s: [100, 100, 100] },
      ],
    },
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
  op: 60,
  st: 0,
  bm: 0,
  ks: {
    o: {
      a: 1,
      k: [
        { t: 0, s: [10], ...linear },
        { t: 27, s: [30], ...linear },
        { t: 60, s: [10] },
      ],
    },
    r: { a: 0, k: 0 },
    a: { a: 0, k: [0, 0, 0] },
    p: { a: 0, k: [60, 108, 0] },
    s: {
      a: 1,
      k: [
        { t: 0, s: [50, 50, 100], ...linear },
        { t: 27, s: [110, 100, 100], ...linear },
        { t: 60, s: [50, 50, 100] },
      ],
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
  op: 60,
  w: 120,
  h: 120,
  nm: "recap-bouncing-ball",
  ddd: 0,
  assets: [],
  // The first layer draws on top.
  layers: [ballLayer, shadowLayer],
};
