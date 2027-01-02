/**
 * Hand-built Lottie animations + frame-accurate trajectory evaluator for the
 * first-launch Pickleball Recap portal slamming in from the top-left over the
 * visible home screen after 500ms.
 *
 * All layers use Bodymovin shape layers (`ty: 4`) with explicit fills/strokes
 * (and `o: 0` transparent fills on stroke-only groups) so `lottie-web`'s SVG
 * renderer never emits default black fills.
 */

export const PORTAL_SLAM_FPS = 60;
export const PORTAL_SLAM_IMPACT_FRAME = 15;
export const PORTAL_SLAM_TOTAL_FRAMES = 48;
export const PORTAL_SLAM_DELAY_MS = 500;

const easeInFast = { o: { x: 0.42, y: 0 }, i: { x: 0.85, y: 0.65 } };
const easeOutStrong = { o: { x: 0.18, y: 0.88 }, i: { x: 0.32, y: 1 } };
const riseQuad = { o: { x: 0.25, y: 0.46 }, i: { x: 0.45, y: 0.94 } };
const fallQuad = { o: { x: 0.55, y: 0.085 }, i: { x: 0.68, y: 0.53 } };
const linear = { o: { x: 0.33, y: 0.33 }, i: { x: 0.67, y: 0.67 } };

const BLACK: readonly [number, number, number, number] = [0, 0, 0, 1];
const LIME: readonly [number, number, number, number] = [0.8, 1, 0, 1];
const YELLOW: readonly [number, number, number, number] = [0.992, 0.878, 0.278, 1];

const defaultGroupTransform = {
  ty: "tr",
  p: { a: 0, k: [0, 0] },
  a: { a: 0, k: [0, 0] },
  s: { a: 0, k: [100, 100] },
  r: { a: 0, k: 0 },
  o: { a: 0, k: 100 },
};

const transparentFill = {
  ty: "fl",
  nm: "transparent-fill",
  c: { a: 0, k: BLACK },
  o: { a: 0, k: 0 },
  r: 1,
};

function makeLinePath(x1: number, y1: number, x2: number, y2: number) {
  return {
    ty: "sh",
    d: 1,
    ks: {
      a: 0,
      k: {
        i: [
          [0, 0],
          [0, 0],
        ],
        o: [
          [0, 0],
          [0, 0],
        ],
        v: [
          [x1, y1],
          [x2, y2],
        ],
        c: false,
      },
    },
  };
}

function makeDiamondPath(radius: number) {
  return {
    ty: "sh",
    d: 1,
    ks: {
      a: 0,
      k: {
        i: [
          [0, 0],
          [0, 0],
          [0, 0],
          [0, 0],
        ],
        o: [
          [0, 0],
          [0, 0],
          [0, 0],
          [0, 0],
        ],
        v: [
          [0, -radius],
          [radius * 0.75, 0],
          [0, radius],
          [-radius * 0.75, 0],
        ],
        c: true,
      },
    },
  };
}

/**
 * 1. Outer Slam FX Lottie (`560x560`, 60fps, 48 frames, one-shot):
 *    - Diagonal speed streaks from the top-left (`frames 0..16`)
 *    - Radial matchday starburst rays + lime/yellow diamond sparks on slam impact (`frames 14..34`)
 */
function buildSpeedStreakLayer(
  index: number,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  length: number,
  color: readonly [number, number, number, number],
  strokeWidth: number,
  inFrame: number,
) {
  const angleRad = Math.atan2(endY - startY, endX - startX);
  const dx = Math.cos(angleRad) * length;
  const dy = Math.sin(angleRad) * length;

  return {
    ddd: 0,
    ind: index,
    ty: 4,
    nm: `speed-streak-${index}`,
    sr: 1,
    ao: 0,
    ip: inFrame,
    op: PORTAL_SLAM_IMPACT_FRAME + 3,
    st: 0,
    bm: 0,
    ks: {
      o: {
        a: 1,
        k: [
          { t: inFrame, s: [0], ...linear },
          { t: inFrame + 2, s: [95], ...linear },
          { t: PORTAL_SLAM_IMPACT_FRAME, s: [90], ...linear },
          { t: PORTAL_SLAM_IMPACT_FRAME + 3, s: [0] },
        ],
      },
      r: { a: 0, k: 0 },
      a: { a: 0, k: [0, 0, 0] },
      p: {
        a: 1,
        k: [
          { t: inFrame, s: [startX, startY, 0], ...easeInFast },
          { t: PORTAL_SLAM_IMPACT_FRAME + 1, s: [endX, endY, 0] },
        ],
      },
      s: { a: 0, k: [100, 100, 100] },
    },
    shapes: [
      {
        ty: "gr",
        nm: "streak",
        it: [
          makeLinePath(-dx, -dy, 0, 0),
          {
            ty: "st",
            nm: "stroke",
            c: { a: 0, k: color },
            o: { a: 0, k: 100 },
            w: { a: 0, k: strokeWidth },
            lc: 2,
            lj: 2,
          },
          transparentFill,
          defaultGroupTransform,
        ],
      },
    ],
  };
}

function buildImpactRayLayer(
  index: number,
  angleDeg: number,
  innerRadius: number,
  outerRadius: number,
  rayLength: number,
  color: readonly [number, number, number, number],
  strokeWidth: number,
) {
  const rad = (angleDeg * Math.PI) / 180;
  const cx = 280;
  const cy = 280;
  const x0 = cx + Math.cos(rad) * innerRadius;
  const y0 = cy + Math.sin(rad) * innerRadius;
  const x1 = cx + Math.cos(rad) * outerRadius;
  const y1 = cy + Math.sin(rad) * outerRadius;
  const tipX = Math.cos(rad) * rayLength;
  const tipY = Math.sin(rad) * rayLength;

  return {
    ddd: 0,
    ind: 20 + index,
    ty: 4,
    nm: `impact-ray-${index}`,
    sr: 1,
    ao: 0,
    ip: PORTAL_SLAM_IMPACT_FRAME - 1,
    op: 34,
    st: 0,
    bm: 0,
    ks: {
      o: {
        a: 1,
        k: [
          { t: PORTAL_SLAM_IMPACT_FRAME - 1, s: [0], ...linear },
          { t: PORTAL_SLAM_IMPACT_FRAME + 1, s: [100], ...linear },
          { t: 24, s: [85], ...linear },
          { t: 33, s: [0] },
        ],
      },
      r: { a: 0, k: 0 },
      a: { a: 0, k: [0, 0, 0] },
      p: {
        a: 1,
        k: [
          { t: PORTAL_SLAM_IMPACT_FRAME, s: [x0, y0, 0], ...easeOutStrong },
          { t: 31, s: [x1, y1, 0] },
        ],
      },
      s: {
        a: 1,
        k: [
          { t: PORTAL_SLAM_IMPACT_FRAME, s: [65, 65, 100], ...easeOutStrong },
          { t: 21, s: [105, 105, 100], ...linear },
          { t: 33, s: [40, 40, 100] },
        ],
      },
    },
    shapes: [
      {
        ty: "gr",
        nm: "ray",
        it: [
          makeLinePath(0, 0, tipX, tipY),
          {
            ty: "st",
            nm: "stroke",
            c: { a: 0, k: color },
            o: { a: 0, k: 100 },
            w: { a: 0, k: strokeWidth },
            lc: 2,
            lj: 2,
          },
          transparentFill,
          defaultGroupTransform,
        ],
      },
    ],
  };
}

function buildImpactSparkLayer(
  index: number,
  angleDeg: number,
  startRadius: number,
  endRadius: number,
  fillColor: readonly [number, number, number, number],
) {
  const rad = (angleDeg * Math.PI) / 180;
  const cx = 280;
  const cy = 280;
  const x0 = cx + Math.cos(rad) * startRadius;
  const y0 = cy + Math.sin(rad) * startRadius;
  const x1 = cx + Math.cos(rad) * endRadius;
  const y1 = cy + Math.sin(rad) * endRadius;

  return {
    ddd: 0,
    ind: 40 + index,
    ty: 4,
    nm: `impact-spark-${index}`,
    sr: 1,
    ao: 0,
    ip: PORTAL_SLAM_IMPACT_FRAME,
    op: 36,
    st: 0,
    bm: 0,
    ks: {
      o: {
        a: 1,
        k: [
          { t: PORTAL_SLAM_IMPACT_FRAME, s: [0], ...linear },
          { t: PORTAL_SLAM_IMPACT_FRAME + 2, s: [100], ...linear },
          { t: 27, s: [90], ...linear },
          { t: 35, s: [0] },
        ],
      },
      r: {
        a: 1,
        k: [
          { t: PORTAL_SLAM_IMPACT_FRAME, s: [-25], ...easeOutStrong },
          { t: 35, s: [45] },
        ],
      },
      a: { a: 0, k: [0, 0, 0] },
      p: {
        a: 1,
        k: [
          { t: PORTAL_SLAM_IMPACT_FRAME, s: [x0, y0, 0], ...easeOutStrong },
          { t: 34, s: [x1, y1, 0] },
        ],
      },
      s: {
        a: 1,
        k: [
          { t: PORTAL_SLAM_IMPACT_FRAME, s: [40, 40, 100], ...easeOutStrong },
          { t: 20, s: [115, 115, 100], ...linear },
          { t: 35, s: [25, 25, 100] },
        ],
      },
    },
    shapes: [
      {
        ty: "gr",
        nm: "diamond",
        it: [
          makeDiamondPath(9),
          {
            ty: "fl",
            nm: "fill",
            c: { a: 0, k: fillColor },
            o: { a: 0, k: 100 },
            r: 1,
          },
          {
            ty: "st",
            nm: "stroke",
            c: { a: 0, k: BLACK },
            o: { a: 0, k: 100 },
            w: { a: 0, k: 2.5 },
            lc: 2,
            lj: 2,
          },
          defaultGroupTransform,
        ],
      },
    ],
  };
}

const RAY_ANGLES = [-155, -125, -75, -35, -8, 22, 55, 108, 145, 175] as const;
const SPARK_ANGLES = [-140, -52, 8, 38, 128, -100] as const;

export const portalSlamBurstAnimation = {
  v: "5.7.4",
  fr: PORTAL_SLAM_FPS,
  ip: 0,
  op: PORTAL_SLAM_TOTAL_FRAMES,
  w: 560,
  h: 560,
  nm: "recap-portal-slam-burst",
  ddd: 0,
  assets: [],
  layers: [
    buildSpeedStreakLayer(1, 24, 34, 210, 200, 92, BLACK, 4.5, 0),
    buildSpeedStreakLayer(2, 74, 18, 252, 178, 78, LIME, 5, 1),
    buildSpeedStreakLayer(3, 18, 92, 192, 246, 84, LIME, 4.5, 1),
    buildSpeedStreakLayer(4, 58, 62, 232, 220, 104, BLACK, 3.5, 2),
    ...RAY_ANGLES.map((angle, idx) =>
      buildImpactRayLayer(
        idx + 1,
        angle,
        175,
        246,
        idx % 2 === 0 ? 28 : 20,
        idx % 3 === 1 ? LIME : BLACK,
        idx % 2 === 0 ? 4 : 3,
      ),
    ),
    ...SPARK_ANGLES.map((angle, idx) =>
      buildImpactSparkLayer(idx + 1, angle, 184, 258, idx % 2 === 0 ? LIME : YELLOW),
    ),
  ],
};

/**
 * 2. Inner Court Smash Lottie (`260x124`, 60fps, 48 frames, one-shot):
 *    A lime pickleball rockets in from the top-left, smashes onto the court at
 *    `PORTAL_SLAM_IMPACT_FRAME`, ripples an elliptical shock ring across the
 *    court floor, bounces twice, and settles cleanly on the court.
 */
const COURT_X = 130;
const COURT_GROUND_Y = 98;

const smashBallGroup = {
  ty: "gr",
  nm: "ball",
  it: [
    { ty: "el", nm: "body", d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [42, 42] } },
    { ty: "fl", nm: "fill", c: { a: 0, k: LIME }, o: { a: 0, k: 100 }, r: 1 },
    { ty: "st", nm: "stroke", c: { a: 0, k: BLACK }, o: { a: 0, k: 100 }, w: { a: 0, k: 3 }, lc: 2, lj: 2 },
    defaultGroupTransform,
  ],
};

const smashHoleGroup = {
  ty: "gr",
  nm: "holes",
  it: [
    { ty: "el", d: 1, p: { a: 0, k: [-7, -6] }, s: { a: 0, k: [6, 6] } },
    { ty: "el", d: 1, p: { a: 0, k: [6, -8] }, s: { a: 0, k: [6, 6] } },
    { ty: "el", d: 1, p: { a: 0, k: [-2, 6] }, s: { a: 0, k: [6, 6] } },
    { ty: "el", d: 1, p: { a: 0, k: [9, 5] }, s: { a: 0, k: [6, 6] } },
    { ty: "fl", c: { a: 0, k: BLACK }, o: { a: 0, k: 100 }, r: 1 },
    defaultGroupTransform,
  ],
};

const courtBallLayer = {
  ddd: 0,
  ind: 1,
  ty: 4,
  nm: "smash-ball",
  sr: 1,
  ao: 0,
  ip: 0,
  op: PORTAL_SLAM_TOTAL_FRAMES,
  st: 0,
  bm: 0,
  ks: {
    o: {
      a: 1,
      k: [
        { t: 0, s: [0], ...linear },
        { t: 3, s: [100], ...linear },
        { t: PORTAL_SLAM_TOTAL_FRAMES - 1, s: [100] },
      ],
    },
    r: {
      a: 1,
      k: [
        { t: 0, s: [-220], ...easeInFast },
        { t: PORTAL_SLAM_IMPACT_FRAME, s: [-20], ...easeOutStrong },
        { t: 33, s: [18], ...easeOutStrong },
        { t: 45, s: [0] },
      ],
    },
    // Anchor at the bottom of the 42px ball so y = COURT_GROUND_Y sits right on the court.
    a: { a: 0, k: [0, 21, 0] },
    p: {
      a: 1,
      k: [
        { t: 0, s: [-22, -16, 0], ...easeInFast },
        { t: PORTAL_SLAM_IMPACT_FRAME, s: [COURT_X, COURT_GROUND_Y, 0], ...riseQuad },
        { t: 24, s: [COURT_X + 4, COURT_GROUND_Y - 46, 0], ...fallQuad },
        { t: 33, s: [COURT_X + 1, COURT_GROUND_Y, 0], ...riseQuad },
        { t: 39, s: [COURT_X, COURT_GROUND_Y - 16, 0], ...fallQuad },
        { t: 45, s: [COURT_X, COURT_GROUND_Y, 0] },
      ],
    },
    s: {
      a: 1,
      k: [
        { t: 0, s: [88, 88, 100], ...linear },
        { t: PORTAL_SLAM_IMPACT_FRAME - 1, s: [94, 108, 100], ...linear },
        { t: PORTAL_SLAM_IMPACT_FRAME, s: [124, 76, 100], ...easeOutStrong },
        { t: 18, s: [96, 105, 100], ...linear },
        { t: 32, s: [100, 100, 100], ...linear },
        { t: 33, s: [110, 90, 100], ...easeOutStrong },
        { t: 36, s: [100, 100, 100], ...linear },
        { t: 45, s: [100, 100, 100] },
      ],
    },
  },
  shapes: [smashHoleGroup, smashBallGroup],
};

const courtTrailLayer = {
  ddd: 0,
  ind: 2,
  ty: 4,
  nm: "smash-trail",
  sr: 1,
  ao: 0,
  ip: 2,
  op: PORTAL_SLAM_IMPACT_FRAME + 3,
  st: 0,
  bm: 0,
  ks: {
    o: {
      a: 1,
      k: [
        { t: 2, s: [0], ...linear },
        { t: 5, s: [85], ...linear },
        { t: PORTAL_SLAM_IMPACT_FRAME, s: [75], ...linear },
        { t: PORTAL_SLAM_IMPACT_FRAME + 2, s: [0] },
      ],
    },
    r: { a: 0, k: 0 },
    a: { a: 0, k: [0, 0, 0] },
    p: { a: 0, k: [0, 0, 0] },
    s: { a: 0, k: [100, 100, 100] },
  },
  shapes: [
    {
      ty: "gr",
      nm: "trail-lines",
      it: [
        makeLinePath(18, 6, COURT_X - 18, COURT_GROUND_Y - 26),
        makeLinePath(6, 22, COURT_X - 34, COURT_GROUND_Y - 14),
        {
          ty: "st",
          nm: "stroke",
          c: { a: 0, k: BLACK },
          o: { a: 0, k: 100 },
          w: { a: 0, k: 2.5 },
          lc: 2,
          lj: 2,
        },
        transparentFill,
        defaultGroupTransform,
      ],
    },
  ],
};

const courtRippleLayer = {
  ddd: 0,
  ind: 3,
  ty: 4,
  nm: "court-impact-ripple",
  sr: 1,
  ao: 0,
  ip: PORTAL_SLAM_IMPACT_FRAME,
  op: 36,
  st: 0,
  bm: 0,
  ks: {
    o: {
      a: 1,
      k: [
        { t: PORTAL_SLAM_IMPACT_FRAME, s: [95], ...linear },
        { t: 24, s: [60], ...linear },
        { t: 35, s: [0] },
      ],
    },
    r: { a: 0, k: 0 },
    a: { a: 0, k: [0, 0, 0] },
    p: { a: 0, k: [COURT_X, COURT_GROUND_Y, 0] },
    s: {
      a: 1,
      k: [
        { t: PORTAL_SLAM_IMPACT_FRAME, s: [35, 35, 100], ...easeOutStrong },
        { t: 35, s: [145, 145, 100] },
      ],
    },
  },
  shapes: [
    {
      ty: "gr",
      nm: "ripple-ellipse",
      it: [
        { ty: "el", d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [108, 26] } },
        {
          ty: "st",
          nm: "stroke",
          c: { a: 0, k: BLACK },
          o: { a: 0, k: 100 },
          w: { a: 0, k: 2.5 },
          lc: 2,
          lj: 2,
        },
        transparentFill,
        defaultGroupTransform,
      ],
    },
  ],
};

const courtShadowLayer = {
  ddd: 0,
  ind: 4,
  ty: 4,
  nm: "court-shadow",
  sr: 1,
  ao: 0,
  ip: 10,
  op: PORTAL_SLAM_TOTAL_FRAMES,
  st: 0,
  bm: 0,
  ks: {
    o: {
      a: 1,
      k: [
        { t: 10, s: [0], ...linear },
        { t: PORTAL_SLAM_IMPACT_FRAME, s: [34], ...linear },
        { t: 24, s: [14], ...linear },
        { t: 33, s: [30], ...linear },
        { t: 39, s: [20], ...linear },
        { t: 45, s: [28] },
      ],
    },
    r: { a: 0, k: 0 },
    a: { a: 0, k: [0, 0, 0] },
    p: {
      a: 1,
      k: [
        { t: 10, s: [COURT_X - 24, COURT_GROUND_Y + 2, 0], ...linear },
        { t: PORTAL_SLAM_IMPACT_FRAME, s: [COURT_X, COURT_GROUND_Y + 2, 0], ...linear },
        { t: 45, s: [COURT_X, COURT_GROUND_Y + 2, 0] },
      ],
    },
    s: {
      a: 1,
      k: [
        { t: 10, s: [50, 50, 100], ...linear },
        { t: PORTAL_SLAM_IMPACT_FRAME, s: [125, 100, 100], ...linear },
        { t: 24, s: [64, 65, 100], ...linear },
        { t: 33, s: [108, 95, 100], ...linear },
        { t: 39, s: [88, 82, 100], ...linear },
        { t: 45, s: [100, 100, 100] },
      ],
    },
  },
  shapes: [
    {
      ty: "gr",
      nm: "shadow-ellipse",
      it: [
        { ty: "el", d: 1, p: { a: 0, k: [0, 0] }, s: { a: 0, k: [46, 9] } },
        { ty: "fl", c: { a: 0, k: BLACK }, o: { a: 0, k: 100 }, r: 1 },
        defaultGroupTransform,
      ],
    },
  ],
};

export const portalCourtSmashAnimation = {
  v: "5.7.4",
  fr: PORTAL_SLAM_FPS,
  ip: 0,
  op: PORTAL_SLAM_TOTAL_FRAMES,
  w: 260,
  h: 124,
  nm: "recap-portal-court-smash",
  ddd: 0,
  assets: [],
  layers: [courtBallLayer, courtTrailLayer, courtRippleLayer, courtShadowLayer],
};

export interface PortalCardPose {
  readonly opacity: number;
  readonly transform: string;
}

interface PoseStop {
  readonly frame: number;
  readonly xVw: number;
  readonly yVh: number;
  readonly xPx: number;
  readonly yPx: number;
  readonly scaleX: number;
  readonly scaleY: number;
  readonly rotateDeg: number;
  readonly opacity: number;
  readonly easing: "in" | "out";
}

const CARD_POSE_STOPS: readonly PoseStop[] = [
  {
    frame: 0,
    xVw: -44,
    yVh: -40,
    xPx: 0,
    yPx: 0,
    scaleX: 0.72,
    scaleY: 0.72,
    rotateDeg: -14,
    opacity: 0,
    easing: "in",
  },
  {
    frame: 3,
    xVw: -36,
    yVh: -32,
    xPx: 0,
    yPx: 0,
    scaleX: 0.78,
    scaleY: 0.78,
    rotateDeg: -11.5,
    opacity: 1,
    easing: "in",
  },
  {
    frame: PORTAL_SLAM_IMPACT_FRAME,
    xVw: 0,
    yVh: 0,
    xPx: 12,
    yPx: 14,
    scaleX: 1.045,
    scaleY: 0.945,
    rotateDeg: 2.6,
    opacity: 1,
    easing: "out",
  },
  {
    frame: 25,
    xVw: 0,
    yVh: 0,
    xPx: -4,
    yPx: -5,
    scaleX: 0.99,
    scaleY: 1.015,
    rotateDeg: -0.8,
    opacity: 1,
    easing: "out",
  },
  {
    frame: 34,
    xVw: 0,
    yVh: 0,
    xPx: 1.5,
    yPx: 1.5,
    scaleX: 1.003,
    scaleY: 0.997,
    rotateDeg: 0.2,
    opacity: 1,
    easing: "out",
  },
  {
    frame: 42,
    xVw: 0,
    yVh: 0,
    xPx: 0,
    yPx: 0,
    scaleX: 1,
    scaleY: 1,
    rotateDeg: 0,
    opacity: 1,
    easing: "out",
  },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** The portal card's position, size and tilt at a frame, as numbers either app can use. */
export type PortalCardMotion = Omit<PoseStop, "frame" | "easing">;

export function evaluatePortalCardMotion(frame: number): PortalCardMotion {
  const first = CARD_POSE_STOPS[0]!;
  const last = CARD_POSE_STOPS[CARD_POSE_STOPS.length - 1]!;
  if (frame <= 0) return first;
  if (frame >= last.frame) return last;

  let segIndex = 0;
  for (let i = 0; i < CARD_POSE_STOPS.length - 1; i++) {
    if (frame >= CARD_POSE_STOPS[i]!.frame && frame <= CARD_POSE_STOPS[i + 1]!.frame) {
      segIndex = i;
      break;
    }
  }

  const from = CARD_POSE_STOPS[segIndex]!;
  const to = CARD_POSE_STOPS[segIndex + 1]!;
  const rawT = (frame - from.frame) / Math.max(1, to.frame - from.frame);
  // Fast accelerating slam-in before impact; smooth decelerating rebound after impact.
  const easedT = from.easing === "in" ? rawT * rawT : 1 - Math.pow(1 - rawT, 2.4);

  return {
    xVw: lerp(from.xVw, to.xVw, easedT),
    yVh: lerp(from.yVh, to.yVh, easedT),
    xPx: lerp(from.xPx, to.xPx, easedT),
    yPx: lerp(from.yPx, to.yPx, easedT),
    scaleX: lerp(from.scaleX, to.scaleX, easedT),
    scaleY: lerp(from.scaleY, to.scaleY, easedT),
    rotateDeg: lerp(from.rotateDeg, to.rotateDeg, easedT),
    opacity: lerp(from.opacity, to.opacity, Math.min(1, rawT * 1.35)),
  };
}

/**
 * Computes the portal card's exact top-left slam CSS `transform` and `opacity`
 * for any Lottie frame `0..PORTAL_SLAM_TOTAL_FRAMES`, keeping the card motion
 * locked 1:1 to `lottie-web`'s `enterFrame` clock.
 */
export function evaluatePortalCardPose(frame: number): PortalCardPose {
  const pose = evaluatePortalCardMotion(frame);
  if (frame <= 0) {
    return {
      opacity: pose.opacity,
      transform: `translate3d(${pose.xVw}vw, ${pose.yVh}vh, 0) scale(${pose.scaleX}, ${pose.scaleY}) rotate(${pose.rotateDeg}deg)`,
    };
  }
  if (frame >= CARD_POSE_STOPS[CARD_POSE_STOPS.length - 1]!.frame) {
    return { opacity: 1, transform: "translate3d(0px, 0px, 0px) scale(1, 1) rotate(0deg)" };
  }

  const { xVw, yVh, xPx, yPx } = pose;
  const xExpr = xVw !== 0 ? `calc(${xVw.toFixed(2)}vw + ${xPx.toFixed(1)}px)` : `${xPx.toFixed(2)}px`;
  const yExpr = yVh !== 0 ? `calc(${yVh.toFixed(2)}vh + ${yPx.toFixed(1)}px)` : `${yPx.toFixed(2)}px`;

  return {
    opacity: Number(pose.opacity.toFixed(3)),
    transform: `translate3d(${xExpr}, ${yExpr}, 0) scale(${pose.scaleX.toFixed(4)}, ${pose.scaleY.toFixed(4)}) rotate(${pose.rotateDeg.toFixed(2)}deg)`,
  };
}
