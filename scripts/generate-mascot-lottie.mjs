#!/usr/bin/env node
/**
 * Generates Duolingo-style Lottie JSON animations (`public/mascot-lottie/<pose>.json`)
 * directly from the vector SVGs in `public/mascot-svg/<pose>.svg`.
 *
 * Compatible with `lottie-web` (SVG renderer) and `@lottiefiles/dotlottie-react`.
 * Every leaf shape's SVG transform matrix is baked into normalized 1024x1024 Bezier
 * coordinates so non-uniform / flipped / rotated Affinity SVG transforms stay exact.
 */

import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const SVG_DIR = path.resolve("public/mascot-svg");
const OUT_DIR = path.resolve("public/mascot-lottie");
const FPS = 30;
const CANVAS = 1024;
const KAPPA = 0.5522847498307936;

// ---------------------------------------------------------------------------
// 1. Minimal SVG XML parser + style & affine matrix accumulator
// ---------------------------------------------------------------------------

function parseAttrs(str) {
  const attrs = {};
  for (const m of str.matchAll(/([a-zA-Z0-9:_-]+)\s*=\s*"([^"]*)"/g)) {
    attrs[m[1]] = m[2];
  }
  return attrs;
}

function parseStyle(str) {
  const out = {};
  if (!str) return out;
  for (const part of str.split(";")) {
    const idx = part.indexOf(":");
    if (idx === -1) continue;
    out[part.slice(0, idx).trim()] = part.slice(idx + 1).trim();
  }
  return out;
}

function parseSvgXml(xml) {
  const cleaned = xml
    .replace(/<\?xml[\s\S]*?\?>/g, "")
    .replace(/<!DOCTYPE[\s\S]*?>/g, "")
    .replace(/<!--[\s\S]*?-->/g, "");

  const root = { tag: "root", attrs: {}, children: [] };
  const stack = [root];
  const tokenRe = /<(\/?)([a-zA-Z0-9:_-]+)([^>]*?)(\/?)>/g;

  for (const m of cleaned.matchAll(tokenRe)) {
    const [, closing, tag, attrStr, selfClosing] = m;
    if (closing) {
      if (stack.length > 1) stack.pop();
    } else {
      const node = {
        tag,
        attrs: parseAttrs(attrStr),
        children: [],
      };
      stack[stack.length - 1].children.push(node);
      if (!selfClosing) stack.push(node);
    }
  }
  return root.children.find((c) => c.tag === "svg");
}

function matMul(m1, m2) {
  const [a1, b1, c1, d1, e1, f1] = m1;
  const [a2, b2, c2, d2, e2, f2] = m2;
  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

function parseTransform(str) {
  if (!str) return [1, 0, 0, 1, 0, 0];
  let m = [1, 0, 0, 1, 0, 0];
  for (const match of str.matchAll(/(matrix|translate|scale|rotate)\s*\(([^)]+)\)/g)) {
    const fn = match[1];
    const nums = match[2]
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    if (fn === "matrix" && nums.length === 6) {
      m = matMul(m, nums);
    } else if (fn === "translate") {
      m = matMul(m, [1, 0, 0, 1, nums[0] || 0, nums[1] || 0]);
    } else if (fn === "scale") {
      const sx = nums[0] ?? 1;
      const sy = nums[1] ?? sx;
      m = matMul(m, [sx, 0, 0, sy, 0, 0]);
    }
  }
  return m;
}

function applyMat(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function matScale(m) {
  const sx = Math.hypot(m[0], m[1]);
  const sy = Math.hypot(m[2], m[3]);
  // Use RMS scale (matches SVG/Affinity stroke scaling under non-uniform transforms)
  return Math.hypot(sx, sy) / Math.SQRT2;
}

// ---------------------------------------------------------------------------
// 2. Color & SVG path -> Lottie Bezier conversion
// ---------------------------------------------------------------------------

function parseColor(val) {
  if (!val || val === "none") return null;
  const s = val.trim().toLowerCase();
  if (s === "black") return [0, 0, 0, 1];
  if (s === "white") return [1, 1, 1, 1];
  if (s.startsWith("#")) {
    const hex = s.slice(1);
    if (hex.length === 3) {
      return [
        parseInt(hex[0] + hex[0], 16) / 255,
        parseInt(hex[1] + hex[1], 16) / 255,
        parseInt(hex[2] + hex[2], 16) / 255,
        1,
      ];
    }
    if (hex.length === 6) {
      return [
        parseInt(hex.slice(0, 2), 16) / 255,
        parseInt(hex.slice(2, 4), 16) / 255,
        parseInt(hex.slice(4, 6), 16) / 255,
        1,
      ];
    }
  }
  const rgb = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/);
  if (rgb) {
    return [
      Number(rgb[1]) / 255,
      Number(rgb[2]) / 255,
      Number(rgb[3]) / 255,
      rgb[4] !== undefined ? Number(rgb[4]) : 1,
    ];
  }
  return [0, 0, 0, 1];
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function parsePathD(d, m) {
  // Tokenize SVG path commands and numbers (supports M, m, L, l, C, c, Z, z)
  const tokens = d.match(/[a-zA-Z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) || [];
  const subpaths = [];
  let cur = null;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let cmd = "";
  let i = 0;

  function startSubpath(x, y) {
    if (cur && cur.v.length > 0) subpaths.push(cur);
    cur = { v: [[x, y]], i: [[0, 0]], o: [[0, 0]], c: false };
    cx = sx = x;
    cy = sy = y;
  }

  function addLine(x, y) {
    if (!cur) startSubpath(x, y);
    cur.v.push([x, y]);
    cur.i.push([0, 0]);
    cur.o.push([0, 0]);
    cx = x;
    cy = y;
  }

  function addCubic(x1, y1, x2, y2, x, y) {
    if (!cur) startSubpath(x, y);
    const prevIdx = cur.v.length - 1;
    const prev = cur.v[prevIdx];
    cur.o[prevIdx] = [x1 - prev[0], y1 - prev[1]];
    cur.v.push([x, y]);
    cur.i.push([x2 - x, y2 - y]);
    cur.o.push([0, 0]);
    cx = x;
    cy = y;
  }

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) {
      cmd = tokens[i++];
      if (cmd === "Z" || cmd === "z") {
        if (cur) {
          cur.c = true;
          // If last vertex duplicates first vertex, fold its in-tangent into vertex 0
          if (cur.v.length > 1) {
            const first = cur.v[0];
            const last = cur.v[cur.v.length - 1];
            if (Math.hypot(first[0] - last[0], first[1] - last[1]) < 0.05) {
              cur.i[0] = cur.i[cur.v.length - 1];
              cur.v.pop();
              cur.i.pop();
              cur.o.pop();
            }
          }
        }
        cx = sx;
        cy = sy;
        continue;
      }
    }

    if (cmd === "M" || cmd === "m") {
      const x = Number(tokens[i++]) + (cmd === "m" ? cx : 0);
      const y = Number(tokens[i++]) + (cmd === "m" ? cy : 0);
      startSubpath(x, y);
      cmd = cmd === "M" ? "L" : "l";
    } else if (cmd === "L" || cmd === "l") {
      const x = Number(tokens[i++]) + (cmd === "l" ? cx : 0);
      const y = Number(tokens[i++]) + (cmd === "l" ? cy : 0);
      addLine(x, y);
    } else if (cmd === "C" || cmd === "c") {
      const rel = cmd === "c";
      const x1 = Number(tokens[i++]) + (rel ? cx : 0);
      const y1 = Number(tokens[i++]) + (rel ? cy : 0);
      const x2 = Number(tokens[i++]) + (rel ? cx : 0);
      const y2 = Number(tokens[i++]) + (rel ? cy : 0);
      const x = Number(tokens[i++]) + (rel ? cx : 0);
      const y = Number(tokens[i++]) + (rel ? cy : 0);
      addCubic(x1, y1, x2, y2, x, y);
    } else {
      i++;
    }
  }
  if (cur && cur.v.length > 0) subpaths.push(cur);

  // Transform all vertices and tangents by affine matrix m
  return subpaths.map((sp) => {
    const tv = [];
    const ti = [];
    const to = [];
    for (let k = 0; k < sp.v.length; k++) {
      const [vx, vy] = sp.v[k];
      const [tvx, tvy] = applyMat(m, vx, vy);
      const [tix, tiy] = applyMat(m, vx + sp.i[k][0], vy + sp.i[k][1]);
      const [tox, toy] = applyMat(m, vx + sp.o[k][0], vy + sp.o[k][1]);
      tv.push([round2(tvx), round2(tvy)]);
      ti.push([round2(tix - tvx), round2(tiy - tvy)]);
      to.push([round2(tox - tvx), round2(toy - tvy)]);
    }
    return { v: tv, i: ti, o: to, c: sp.c };
  });
}

function ellipseToSubpath(cx, cy, rx, ry, m) {
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  const pts = [
    { v: [cx, cy - ry], i: [-kx, 0], o: [kx, 0] },
    { v: [cx + rx, cy], i: [0, -ky], o: [0, ky] },
    { v: [cx, cy + ry], i: [kx, 0], o: [-kx, 0] },
    { v: [cx - rx, cy], i: [0, ky], o: [0, -ky] },
  ];
  const tv = [];
  const ti = [];
  const to = [];
  for (const p of pts) {
    const [tvx, tvy] = applyMat(m, p.v[0], p.v[1]);
    const [tix, tiy] = applyMat(m, p.v[0] + p.i[0], p.v[1] + p.i[1]);
    const [tox, toy] = applyMat(m, p.v[0] + p.o[0], p.v[1] + p.o[1]);
    tv.push([round2(tvx), round2(tvy)]);
    ti.push([round2(tix - tvx), round2(tiy - tvy)]);
    to.push([round2(tox - tvx), round2(toy - tvy)]);
  }
  return [{ v: tv, i: ti, o: to, c: true }];
}

function rectToSubpath(x, y, w, h, m) {
  const corners = [
    [x, y],
    [x + w, y],
    [x + w, y + h],
    [x, y + h],
  ];
  const tv = corners.map(([px, py]) => {
    const [tx, ty] = applyMat(m, px, py);
    return [round2(tx), round2(ty)];
  });
  return [{ v: tv, i: [[0, 0], [0, 0], [0, 0], [0, 0]], o: [[0, 0], [0, 0], [0, 0], [0, 0]], c: true }];
}

function subpathBbox(subpaths) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const sp of subpaths) {
    for (const [x, y] of sp.v) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
  }
  return { minX, minY, maxX, maxY };
}

function mergeBboxes(items) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const it of items) {
    if (!it.bbox) continue;
    if (it.bbox.minX < minX) minX = it.bbox.minX;
    if (it.bbox.minY < minY) minY = it.bbox.minY;
    if (it.bbox.maxX > maxX) maxX = it.bbox.maxX;
    if (it.bbox.maxY > maxY) maxY = it.bbox.maxY;
  }
  return { minX, minY, maxX, maxY };
}

/**
 * Extracts all leaf shapes from an SVG in painter's order (back-to-front),
 * tagging each leaf with its ancestor group IDs and normalized 1024x1024 geometry.
 */
function extractSvgShapes(svgText) {
  const svg = parseSvgXml(svgText);
  const vb = (svg.attrs.viewBox || "0 0 1024 1024").trim().split(/[\s,]+/).map(Number);
  const scaleToCanvas = CANVAS / vb[2];
  const rootMat = [scaleToCanvas, 0, 0, scaleToCanvas, -vb[0] * scaleToCanvas, -vb[1] * scaleToCanvas];
  const rootStyle = parseStyle(svg.attrs.style);
  const leaves = [];

  function walk(node, mat, inheritedStyle, ancestorIds, topChildIdx) {
    const localMat = parseTransform(node.attrs.transform);
    const nextMat = matMul(mat, localMat);
    const style = { ...inheritedStyle, ...parseStyle(node.attrs.style) };
    const id = node.attrs.id || null;
    const nextAncestors = id ? [...ancestorIds, id] : ancestorIds;

    if (node.tag === "g" || node.tag === "svg") {
      node.children.forEach((child, idx) => {
        walk(child, nextMat, style, nextAncestors, node.tag === "svg" ? idx : topChildIdx);
      });
      return;
    }

    let subpaths = null;
    if (node.tag === "path" && node.attrs.d) {
      subpaths = parsePathD(node.attrs.d, nextMat);
    } else if (node.tag === "ellipse") {
      subpaths = ellipseToSubpath(
        Number(node.attrs.cx || 0),
        Number(node.attrs.cy || 0),
        Number(node.attrs.rx || 0),
        Number(node.attrs.ry || 0),
        nextMat
      );
    } else if (node.tag === "circle") {
      const r = Number(node.attrs.r || 0);
      subpaths = ellipseToSubpath(Number(node.attrs.cx || 0), Number(node.attrs.cy || 0), r, r, nextMat);
    } else if (node.tag === "rect") {
      subpaths = rectToSubpath(
        Number(node.attrs.x || 0),
        Number(node.attrs.y || 0),
        Number(node.attrs.width || 0),
        Number(node.attrs.height || 0),
        nextMat
      );
    }
    if (!subpaths || subpaths.length === 0) return;

    // SVG default fill is black if omitted
    const fillVal = style.fill !== undefined ? style.fill : "#000000";
    const fillColor = parseColor(fillVal);
    const strokeColor = parseColor(style.stroke);
    const rawStrokeWidth = parseFloat(style["stroke-width"] || "0");
    const strokeWidth = strokeColor ? round2(rawStrokeWidth * matScale(nextMat)) : 0;
    const strokeOpacity = style["stroke-opacity"] !== undefined ? parseFloat(style["stroke-opacity"]) * 100 : 100;
    const lcMap = { butt: 1, round: 2, square: 3 };
    const ljMap = { miter: 1, round: 2, bevel: 3 };

    leaves.push({
      order: leaves.length,
      topChildIdx,
      ancestors: nextAncestors,
      tag: node.tag,
      subpaths,
      bbox: subpathBbox(subpaths),
      fill: fillColor,
      fillRule: style["fill-rule"] === "evenodd" ? 2 : 1,
      stroke: strokeColor,
      strokeWidth,
      strokeOpacity,
      lineCap: lcMap[style["stroke-linecap"]] || 2,
      lineJoin: ljMap[style["stroke-linejoin"]] || 2,
      miterLimit: parseFloat(style["stroke-miterlimit"] || "4"),
    });
  }

  walk(svg, rootMat, rootStyle, [], -1);
  return leaves;
}

function leafToLottieGroup(leaf, idx) {
  const it = [];
  for (let s = 0; s < leaf.subpaths.length; s++) {
    it.push({
      ty: "sh",
      d: 1,
      ks: { a: 0, k: leaf.subpaths[s] },
      nm: `Path ${s + 1}`,
    });
  }

  // Always include an explicit fill (o:0 when fill is none) so lottie-web SVG never defaults to black
  if (leaf.fill) {
    it.push({
      ty: "fl",
      c: { a: 0, k: leaf.fill },
      o: { a: 0, k: 100 },
      r: leaf.fillRule,
      bm: 0,
      nm: "Fill",
    });
  } else {
    it.push({
      ty: "fl",
      c: { a: 0, k: [0, 0, 0, 1] },
      o: { a: 0, k: 0 },
      r: 1,
      bm: 0,
      nm: "NoFill",
    });
  }

  if (leaf.stroke && leaf.strokeWidth > 0) {
    it.push({
      ty: "st",
      c: { a: 0, k: leaf.stroke },
      o: { a: 0, k: round2(leaf.strokeOpacity) },
      w: { a: 0, k: leaf.strokeWidth },
      lc: leaf.lineCap,
      lj: leaf.lineJoin,
      ml: leaf.miterLimit,
      bm: 0,
      nm: "Stroke",
    });
  }

  it.push({
    ty: "tr",
    p: { a: 0, k: [0, 0] },
    a: { a: 0, k: [0, 0] },
    s: { a: 0, k: [100, 100] },
    r: { a: 0, k: 0 },
    o: { a: 0, k: 100 },
    sk: { a: 0, k: 0 },
    sa: { a: 0, k: 0 },
    nm: "Transform",
  });

  return { ty: "gr", it, nm: `Shape ${idx + 1}`, bm: 0 };
}

// ---------------------------------------------------------------------------
// 3. Bodymovin keyframe & layer builders
// ---------------------------------------------------------------------------

const EASE = {
  inOut: { o: { x: [0.42], y: [0] }, i: { x: [0.58], y: [1] } },
  out: { o: { x: [0.16], y: [0.88] }, i: { x: [0.3], y: [1] } },
  linear: { o: { x: [0.33], y: [0.33] }, i: { x: [0.67], y: [0.67] } },
};

function makeKfProp(keys, isVec = false, easeName = "inOut") {
  const e = EASE[easeName] || EASE.inOut;
  const k = keys.map(([sec, val], idx) => {
    const t = round2(sec * FPS);
    const s = isVec ? val.map(round2) : [round2(val)];
    if (idx === keys.length - 1) {
      return { t, s };
    }
    const nextVal = keys[idx + 1][1];
    const end = isVec ? nextVal.map(round2) : [round2(nextVal)];
    if (isVec) {
      return {
        t,
        s,
        e: end,
        o: { x: e.o.x[0], y: e.o.y[0] },
        i: { x: e.i.x[0], y: e.i.y[0] },
      };
    }
    return { t, s, e: end, o: e.o, i: e.i };
  });
  return { a: 1, k };
}

function makeTransform({
  pivot = [512, 512],
  posKeys = null,
  scaleKeys = null,
  rotKeys = null,
  opacityKeys = null,
  ease = "inOut",
  positionOffset = null,
} = {}) {
  const [px, py] = pivot.map(round2);
  const p = posKeys
    ? makeKfProp(
        posKeys.map(([t, [dx, dy]]) => [t, [px + dx, py + dy, 0]]),
        true,
        ease
      )
    : { a: 0, k: [px + (positionOffset ? positionOffset[0] : 0), py + (positionOffset ? positionOffset[1] : 0), 0] };

  const s = scaleKeys
    ? makeKfProp(
        scaleKeys.map(([t, [sx, sy]]) => [t, [sx * 100, sy * 100, 100]]),
        true,
        ease
      )
    : { a: 0, k: [100, 100, 100] };

  const r = rotKeys ? makeKfProp(rotKeys, false, ease) : { a: 0, k: 0 };
  const o = opacityKeys ? makeKfProp(opacityKeys, false, ease) : { a: 0, k: 100 };

  return {
    o,
    r,
    p,
    a: { a: 0, k: [px, py, 0] },
    s,
  };
}

function makeNullLayer({ ind, nm, parent, op, pivot, posKeys, scaleKeys, rotKeys, opacityKeys, ease }) {
  const layer = {
    ddd: 0,
    ind,
    ty: 3,
    nm,
    sr: 1,
    ks: makeTransform({ pivot, posKeys, scaleKeys, rotKeys, opacityKeys, ease }),
    ao: 0,
    ip: 0,
    op,
    st: 0,
    bm: 0,
  };
  if (parent != null) layer.parent = parent;
  return layer;
}

function makeShapeLayer({ ind, nm, parent, op, leaves, pivot, posKeys, scaleKeys, rotKeys, opacityKeys, ease }) {
  // Lottie renders shapes[0] on top, so reverse painter's order (SVG back-to-front -> Lottie front-to-back)
  const shapes = [...leaves].reverse().map((leaf, i) => leafToLottieGroup(leaf, i));
  const layer = {
    ddd: 0,
    ind,
    ty: 4,
    nm,
    sr: 1,
    ks: makeTransform({ pivot, posKeys, scaleKeys, rotKeys, opacityKeys, ease }),
    ao: 0,
    shapes,
    ip: 0,
    op,
    st: 0,
    bm: 0,
  };
  if (parent != null) layer.parent = parent;
  return layer;
}

function buildLottie(name, durationSec, layersBackToFront) {
  const op = Math.round(durationSec * FPS);
  // Lottie renders layers[0] on top, so reverse back-to-front array
  const layers = [...layersBackToFront].reverse();
  return {
    v: "5.12.2",
    fr: FPS,
    ip: 0,
    op,
    w: CANVAS,
    h: CANVAS,
    nm: name,
    ddd: 0,
    assets: [],
    layers,
  };
}

function blinkScaleKeys(blinkAt, dur) {
  return [
    [0, [1, 1]],
    [blinkAt - 0.06, [1, 1]],
    [blinkAt, [1.06, 0.1]],
    [blinkAt + 0.09, [1, 1]],
    [dur, [1, 1]],
  ];
}

// ---------------------------------------------------------------------------
// 4. Per-pose Duolingo-style choreography (all 10 poses)
// ---------------------------------------------------------------------------

function buildShort(leaves) {
  const dur = 0.9;
  const op = Math.round(dur * FPS);
  const rootId = 1;
  const jarBox = mergeBboxes(leaves);
  const pivot = [(jarBox.minX + jarBox.maxX) / 2, jarBox.maxY - 12];

  const faceLeaves = leaves.filter((l) => l.ancestors.includes("face"));
  const eye1 = faceLeaves[0];
  const eye2 = faceLeaves[1];
  const fleckLeaves = leaves.filter((l) => l.ancestors.includes("Layer4"));
  const waveLine = leaves.find((l) => !l.ancestors.includes("face") && !l.ancestors.includes("Layer4") && l.bbox.minY > 450 && l.bbox.maxY < 540);
  const excluded = new Set([eye1, eye2, waveLine, ...fleckLeaves].filter(Boolean));
  const baseLeaves = leaves.filter((l) => !excluded.has(l));

  const layers = [
    makeNullLayer({
      ind: rootId,
      nm: "ShortRoot",
      op,
      pivot,
      posKeys: [[0, [0, 0]], [0.12, [0, 4]], [0.28, [0, -24]], [0.48, [0, 3]], [0.7, [0, -2]], [0.9, [0, 0]]],
      scaleKeys: [[0, [1, 1]], [0.12, [1.06, 0.93]], [0.28, [0.95, 1.06]], [0.48, [1.03, 0.97]], [0.7, [0.99, 1.01]], [0.9, [1, 1]]],
      rotKeys: [[0, 0], [0.16, -5], [0.36, 4.5], [0.56, -2.5], [0.74, 1], [0.9, 0]],
    }),
    makeShapeLayer({ ind: 2, nm: "JarBase", parent: rootId, op, leaves: baseLeaves, pivot }),
  ];

  if (waveLine) {
    const wb = waveLine.bbox;
    layers.push(
      makeShapeLayer({
        ind: 3,
        nm: "RelishWave",
        parent: rootId,
        op,
        leaves: [waveLine],
        pivot: [(wb.minX + wb.maxX) / 2, (wb.minY + wb.maxY) / 2],
        rotKeys: [[0, 0], [0.22, 2.2], [0.44, -2.2], [0.68, 1], [0.9, 0]],
      })
    );
  }

  if (fleckLeaves.length) {
    const fb = mergeBboxes(fleckLeaves);
    layers.push(
      makeShapeLayer({
        ind: 4,
        nm: "RelishFlecks",
        parent: rootId,
        op,
        leaves: fleckLeaves,
        pivot: [(fb.minX + fb.maxX) / 2, (fb.minY + fb.maxY) / 2],
        posKeys: [[0, [0, 0]], [0.22, [0, -6]], [0.46, [0, 4]], [0.72, [0, -1]], [0.9, [0, 0]]],
      })
    );
  }

  [eye1, eye2].forEach((eye, idx) => {
    if (!eye) return;
    const eb = eye.bbox;
    layers.push(
      makeShapeLayer({
        ind: 5 + idx,
        nm: `Eye${idx + 1}`,
        parent: rootId,
        op,
        leaves: [eye],
        pivot: [(eb.minX + eb.maxX) / 2, (eb.minY + eb.maxY) / 2],
        scaleKeys: blinkScaleKeys(0.28, dur),
      })
    );
  });

  return buildLottie("relly-short", dur, layers);
}

function buildWave(leaves) {
  const dur = 3.2;
  const op = Math.round(dur * FPS);
  const bodyId = 1;

  const rarm = leaves.filter((l) => l.ancestors.includes("rarm"));
  const lfoot = leaves.filter((l) => l.ancestors.includes("lfoot"));
  const rfoot = leaves.filter((l) => l.ancestors.includes("rfoot"));
  const larm = leaves.filter((l) => l.ancestors.includes("larm"));
  const face = leaves.filter((l) => l.ancestors.includes("face"));
  const eye1 = face[0];
  const eye2 = face[1];
  const jar = leaves.filter((l) => l.ancestors.includes("jar") && l !== eye1 && l !== eye2);

  const jb = mergeBboxes(jar);
  const jPivot = [(jb.minX + jb.maxX) / 2, jb.maxY];
  const lb = mergeBboxes(larm);
  const rb = mergeBboxes(rarm);

  const layers = [
    makeNullLayer({
      ind: bodyId,
      nm: "UpperBody",
      op,
      pivot: jPivot,
      posKeys: [[0, [0, 0]], [0.1, [0, 10]], [0.26, [0, -22]], [0.46, [0, 5]], [0.64, [0, 0]], [1.5, [0, 0]], [2.35, [0, -6]], [3.2, [0, 0]]],
      scaleKeys: [[0, [1, 1]], [0.1, [1.05, 0.94]], [0.26, [0.96, 1.05]], [0.46, [1.03, 0.97]], [0.64, [1, 1]], [1.5, [1, 1]], [2.35, [0.99, 1.015]], [3.2, [1, 1]]],
      rotKeys: [[0, 0], [0.26, -2.2], [0.64, 1.4], [1.1, -1.1], [1.55, 0], [3.2, 0]],
    }),
    makeShapeLayer({ ind: 2, nm: "Feet", op, leaves: [...lfoot, ...rfoot], pivot: jPivot }),
    makeShapeLayer({
      ind: 3,
      nm: "RightArm",
      parent: bodyId,
      op,
      leaves: rarm,
      pivot: [rb.minX + 18, rb.maxY - 28],
      rotKeys: [[0, 0], [0.26, -8.5], [0.58, 3.5], [0.92, -5], [1.35, 0], [2.35, -1.8], [3.2, 0]],
    }),
    makeShapeLayer({
      ind: 4,
      nm: "LeftArm",
      parent: bodyId,
      op,
      leaves: larm,
      pivot: [lb.maxX - 12, lb.maxY - 24],
      rotKeys: [[0, 0], [0.18, 16], [0.4, -14], [0.62, 16], [0.84, -12], [1.06, 11], [1.3, -4.5], [1.55, 0], [3.2, 0]],
    }),
    makeShapeLayer({ ind: 5, nm: "Jar", parent: bodyId, op, leaves: jar, pivot: jPivot }),
  ];

  [eye1, eye2].forEach((eye, idx) => {
    if (!eye) return;
    const eb = eye.bbox;
    layers.push(
      makeShapeLayer({
        ind: 6 + idx,
        nm: `Eye${idx + 1}`,
        parent: bodyId,
        op,
        leaves: [eye],
        pivot: [(eb.minX + eb.maxX) / 2, (eb.minY + eb.maxY) / 2],
        scaleKeys: blinkScaleKeys(2.18, dur),
      })
    );
  });

  return buildLottie("relly-wave", dur, layers);
}

function buildPeek(leaves) {
  const dur = 3.0;
  const op = Math.round(dur * FPS);
  const bodyId = 1;

  const larm = leaves.filter((l) => l.ancestors.includes("larm"));
  const excl = leaves.filter((l) => l.ancestors.includes("Layer7"));
  const face = leaves.filter((l) => l.ancestors.includes("face"));
  const eye1 = face[0];
  const eye2 = face[1];
  const jar = leaves.filter((l) => l.ancestors.includes("jar") && l !== eye1 && l !== eye2);
  // The gripping hand on the bottom-right rim is outside jar, larm, and Layer7
  const rimHand = leaves.filter(
    (l) => !l.ancestors.includes("jar") && !l.ancestors.includes("larm") && !l.ancestors.includes("Layer7")
  );

  const jb = mergeBboxes(jar);
  const jPivot = [(jb.minX + jb.maxX) / 2, jb.maxY];
  const lb = mergeBboxes(larm);
  const eb = mergeBboxes(excl);
  const drop = (jb.maxY - jb.minY) * 0.32;

  const layers = [
    makeNullLayer({
      ind: bodyId,
      nm: "PeekBody",
      op,
      pivot: jPivot,
      posKeys: [[0, [0, drop]], [0.32, [0, -drop * 0.08]], [0.52, [0, drop * 0.02]], [0.68, [0, 0]], [3.0, [0, 0]]],
      scaleKeys: [[0, [0.94, 0.72]], [0.32, [0.97, 1.05]], [0.52, [1.02, 0.98]], [0.68, [1, 1]], [3.0, [1, 1]]],
      rotKeys: [[0, 0], [1.4, 0], [1.85, 2.5], [2.55, 2.5], [3.0, 0]],
      ease: "out",
    }),
    makeShapeLayer({
      ind: 2,
      nm: "LeftArm",
      parent: bodyId,
      op,
      leaves: larm,
      pivot: [lb.maxX - 16, lb.maxY - 24],
      rotKeys: [[0, 0], [0.45, 0], [0.65, 16], [0.85, -14], [1.05, 12], [1.28, 0], [3.0, 0]],
    }),
    makeShapeLayer({ ind: 3, nm: "Jar", parent: bodyId, op, leaves: jar, pivot: jPivot }),
    // Eyes in front of jar
    ...[eye1, eye2].filter(Boolean).map((eye, idx) => {
      const box = eye.bbox;
      return makeShapeLayer({
        ind: 4 + idx,
        nm: `Eye${idx + 1}`,
        parent: bodyId,
        op,
        leaves: [eye],
        pivot: [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2],
        scaleKeys: blinkScaleKeys(2.03, dur),
      });
    }),
    // Gripping hand IN FRONT OF the jar, anchored on the bottom-right line
    makeShapeLayer({ ind: 6, nm: "RimHandFront", parent: bodyId, op, leaves: rimHand, pivot: jPivot }),
    // Exclamation mark pops in with overshoot
    makeShapeLayer({
      ind: 7,
      nm: "Exclamation",
      op,
      leaves: excl,
      pivot: [(eb.minX + eb.maxX) / 2, eb.maxY],
      scaleKeys: [[0, [0, 0]], [0.24, [0, 0]], [0.44, [1.22, 1.22]], [0.58, [0.94, 0.94]], [0.72, [1, 1]], [3.0, [1, 1]]],
      rotKeys: [[0, -14], [0.24, -14], [0.46, 7], [0.66, 0], [3.0, 0]],
      ease: "out",
    }),
  ];

  return buildLottie("relly-peek", dur, layers);
}

function buildCelebrate(leaves) {
  const dur = 3.0;
  const op = Math.round(dur * FPS);
  const rootId = 1;

  const confetti = leaves.filter((l) => l.ancestors.includes("Layer1"));
  const rleg = leaves.filter((l) => l.ancestors.includes("rleg"));
  const lleg = leaves.filter((l) => l.ancestors.includes("lleg"));
  const larm = leaves.filter((l) => l.ancestors.includes("larm"));
  const rarm = leaves.filter((l) => l.ancestors.includes("rarm"));
  const face = leaves.filter((l) => l.ancestors.includes("face"));
  const eye1 = face[0];
  const eye2 = face[1];
  const jarAndPieces = leaves.filter(
    (l) => (l.ancestors.includes("jar") || l.ancestors.includes("pieces") || l.ancestors.includes("face")) && l !== eye1 && l !== eye2
  );

  const jb = mergeBboxes(jarAndPieces);
  const jPivot = [(jb.minX + jb.maxX) / 2, jb.maxY];
  const lb = mergeBboxes(larm);
  const rb = mergeBboxes(rarm);
  const llb = mergeBboxes(lleg);
  const rlb = mergeBboxes(rleg);

  const layers = [
    makeNullLayer({
      ind: rootId,
      nm: "CharRoot",
      op,
      pivot: jPivot,
      posKeys: [[0, [0, 0]], [0.14, [0, 20]], [0.4, [0, -52]], [0.68, [0, 10]], [0.88, [0, -16]], [1.1, [0, 4]], [1.3, [0, 0]], [2.15, [0, -6]], [3.0, [0, 0]]],
      scaleKeys: [[0, [1, 1]], [0.14, [1.08, 0.9]], [0.4, [0.93, 1.08]], [0.68, [1.06, 0.93]], [0.88, [0.97, 1.03]], [1.1, [1.02, 0.98]], [1.3, [1, 1]], [2.15, [0.99, 1.015]], [3.0, [1, 1]]],
      rotKeys: [[0, 0], [0.14, -2.5], [0.42, 3.5], [0.72, -2.2], [1.05, 1.2], [1.35, 0], [3.0, 0]],
    }),
    makeShapeLayer({
      ind: 2,
      nm: "Confetti",
      op,
      leaves: confetti,
      pivot: [512, 460],
      posKeys: [[0, [0, 40]], [0.16, [0, 40]], [0.52, [0, -8]], [2.0, [0, 52]], [3.0, [0, 52]]],
      scaleKeys: [[0, [0.25, 0.25]], [0.16, [0.25, 0.25]], [0.48, [1.06, 1.06]], [0.95, [1, 1]], [2.1, [1.04, 1.04]], [3.0, [1.04, 1.04]]],
      opacityKeys: [[0, 0], [0.15, 0], [0.32, 100], [1.55, 100], [2.05, 0], [3.0, 0]],
      ease: "out",
    }),
    makeShapeLayer({
      ind: 3,
      nm: "RightLeg",
      parent: rootId,
      op,
      leaves: rleg,
      pivot: [rlb.minX + 25, rlb.minY + 20],
      rotKeys: [[0, 0], [0.4, -12], [0.68, 3.5], [0.88, -6], [1.2, 0], [3.0, 0]],
    }),
    makeShapeLayer({
      ind: 4,
      nm: "LeftLeg",
      parent: rootId,
      op,
      leaves: lleg,
      pivot: [llb.maxX - 25, llb.minY + 20],
      rotKeys: [[0, 0], [0.4, 12], [0.68, -3.5], [0.88, 6], [1.2, 0], [3.0, 0]],
    }),
    makeShapeLayer({
      ind: 5,
      nm: "LeftArm",
      parent: rootId,
      op,
      leaves: larm,
      pivot: [lb.maxX - 15, lb.maxY - 25],
      rotKeys: [[0, 0], [0.14, -9], [0.4, 16], [0.68, -5], [0.92, 10], [1.3, 0], [3.0, 0]],
    }),
    makeShapeLayer({
      ind: 6,
      nm: "RightArm",
      parent: rootId,
      op,
      leaves: rarm,
      pivot: [rb.minX + 20, rb.maxY - 25],
      rotKeys: [[0, 0], [0.14, 6], [0.4, -7], [0.64, 4], [0.88, -5], [1.12, 2], [1.35, 0], [3.0, 0]],
    }),
    makeShapeLayer({ ind: 7, nm: "Jar", parent: rootId, op, leaves: jarAndPieces, pivot: jPivot }),
    ...[eye1, eye2].filter(Boolean).map((eye, idx) => {
      const box = eye.bbox;
      return makeShapeLayer({
        ind: 8 + idx,
        nm: `Eye${idx + 1}`,
        parent: rootId,
        op,
        leaves: [eye],
        pivot: [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2],
        scaleKeys: blinkScaleKeys(2.32, dur),
      });
    }),
  ];

  return buildLottie("relly-celebrate", dur, layers);
}

function buildHyped(leaves) {
  const dur = 3.0;
  const op = Math.round(dur * FPS);
  const frameId = 10;
  const rootId = 1;

  const rleg = leaves.filter((l) => l.ancestors.includes("rleg"));
  const lleg = leaves.filter((l) => l.ancestors.includes("lleg"));
  const larm = leaves.filter((l) => l.ancestors.includes("larm"));
  const rarm = leaves.filter((l) => l.ancestors.includes("rarm"));
  const confetti = leaves.filter((l) => l.ancestors.includes("Layer1"));
  const mouth = leaves.filter((l) => l.ancestors.includes("Layer2"));
  const jarAndFace = leaves.filter(
    (l) => (l.ancestors.includes("jar") || l.ancestors.includes("pieces") || l.ancestors.includes("face")) && !l.ancestors.includes("Layer2")
  );

  const jb = mergeBboxes(jarAndFace);
  const jPivot = [(jb.minX + jb.maxX) / 2, jb.maxY];
  const lb = mergeBboxes(larm);
  const rb = mergeBboxes(rarm);
  const llb = mergeBboxes(lleg);
  const rlb = mergeBboxes(rleg);
  const mb = mergeBboxes(mouth);

  const layers = [
    // Scale scene slightly inside 1024x1024 so high jumps, paddle shake, and confetti never clip edges
    makeNullLayer({
      ind: frameId,
      nm: "HypedFrame",
      op,
      pivot: [512, 512],
      scaleKeys: [[0, [0.85, 0.85]], [dur, [0.85, 0.85]]],
    }),
    makeNullLayer({
      ind: rootId,
      nm: "CharRoot",
      parent: frameId,
      op,
      pivot: jPivot,
      posKeys: [[0, [0, 0]], [0.12, [0, 18]], [0.38, [0, -38]], [0.64, [0, 12]], [0.92, [0, -26]], [1.2, [0, 6]], [1.45, [0, 0]], [2.22, [0, -8]], [3.0, [0, 0]]],
      scaleKeys: [[0, [1, 1]], [0.12, [1.08, 0.9]], [0.38, [0.93, 1.07]], [0.64, [1.06, 0.93]], [0.92, [0.95, 1.05]], [1.2, [1.03, 0.97]], [1.45, [1, 1]], [2.22, [0.985, 1.02]], [3.0, [1, 1]]],
      rotKeys: [[0, 0], [0.38, 4], [0.66, -3], [0.94, 3], [1.25, -1.5], [1.5, 0], [3.0, 0]],
    }),
    makeShapeLayer({
      ind: 2,
      nm: "RightLeg",
      parent: rootId,
      op,
      leaves: rleg,
      pivot: [rlb.minX + 25, rlb.minY + 20],
      rotKeys: [[0, 0], [0.38, -14], [0.64, 5], [0.92, -10], [1.3, 0], [3.0, 0]],
    }),
    makeShapeLayer({
      ind: 3,
      nm: "LeftLeg",
      parent: rootId,
      op,
      leaves: lleg,
      pivot: [llb.maxX - 25, llb.minY + 20],
      rotKeys: [[0, 0], [0.38, 14], [0.64, -5], [0.92, 10], [1.3, 0], [3.0, 0]],
    }),
    makeShapeLayer({
      ind: 4,
      nm: "LeftArm",
      parent: rootId,
      op,
      leaves: larm,
      pivot: [lb.maxX - 15, lb.maxY - 25],
      rotKeys: [[0, 0], [0.36, 16], [0.64, -5], [0.92, 13], [1.25, -3], [1.5, 0], [3.0, 0]],
    }),
    makeShapeLayer({
      ind: 5,
      nm: "RightArm",
      parent: rootId,
      op,
      leaves: rarm,
      pivot: [rb.minX + 20, rb.maxY - 25],
      rotKeys: [[0, 0], [0.24, -10], [0.44, 7], [0.64, -10], [0.84, 6], [1.04, -8], [1.26, 3], [1.5, 0], [3.0, 0]],
    }),
    makeShapeLayer({ ind: 6, nm: "Jar", parent: rootId, op, leaves: jarAndFace, pivot: jPivot }),
    makeShapeLayer({
      ind: 7,
      nm: "Mouth",
      parent: rootId,
      op,
      leaves: mouth,
      pivot: [(mb.minX + mb.maxX) / 2, (mb.minY + mb.maxY) / 2],
      scaleKeys: [[0, [1, 1]], [0.36, [1.12, 1.15]], [0.72, [0.96, 0.96]], [1.06, [1.08, 1.1]], [1.5, [1, 1]], [3.0, [1, 1]]],
    }),
    makeShapeLayer({
      ind: 8,
      nm: "Confetti",
      parent: frameId,
      op,
      leaves: confetti,
      pivot: [512, 460],
      posKeys: [[0, [0, 32]], [0.14, [0, 32]], [0.48, [0, -10]], [2.15, [0, 44]], [3.0, [0, 44]]],
      scaleKeys: [[0, [0.2, 0.2]], [0.14, [0.2, 0.2]], [0.44, [1.02, 1.02]], [0.95, [0.98, 0.98]], [2.2, [1.0, 1.0]], [3.0, [1.0, 1.0]]],
      opacityKeys: [[0, 0], [0.14, 0], [0.3, 100], [1.7, 100], [2.2, 0], [3.0, 0]],
      ease: "out",
    }),
  ];

  return buildLottie("relly-hyped", dur, layers);
}

function buildRunning(leaves) {
  const dur = 0.72;
  const op = Math.round(dur * FPS);
  const rootId = 1;

  const rleg = leaves.filter((l) => l.ancestors.includes("rleg"));
  const lleg = leaves.filter((l) => l.ancestors.includes("lleg"));
  const larm = leaves.filter((l) => l.ancestors.includes("larm"));
  const rarm = leaves.filter((l) => l.ancestors.includes("rarm"));
  const jar = leaves.filter((l) => l.ancestors.includes("jar") || l.ancestors.includes("pieces") || l.ancestors.includes("face"));

  const jb = mergeBboxes(jar);
  const jPivot = [(jb.minX + jb.maxX) / 2, jb.maxY];
  const lb = mergeBboxes(larm);
  const rb = mergeBboxes(rarm);
  const llb = mergeBboxes(lleg);
  const rlb = mergeBboxes(rleg);

  const layers = [
    makeNullLayer({
      ind: rootId,
      nm: "Runner",
      op,
      pivot: jPivot,
      posKeys: [[0, [0, 12]], [0.18, [0, -24]], [0.36, [0, 12]], [0.54, [0, -24]], [0.72, [0, 12]]],
      scaleKeys: [[0, [1.04, 0.96]], [0.18, [0.96, 1.05]], [0.36, [1.04, 0.96]], [0.54, [0.96, 1.05]], [0.72, [1.04, 0.96]]],
      rotKeys: [[0, 2.5], [0.18, -2.5], [0.36, 2.5], [0.54, -2.5], [0.72, 2.5]],
    }),
    makeShapeLayer({
      ind: 2,
      nm: "RightLeg",
      parent: rootId,
      op,
      leaves: rleg,
      pivot: [rlb.minX + 25, rlb.minY + 18],
      rotKeys: [[0, -18], [0.36, 16], [0.72, -18]],
    }),
    makeShapeLayer({
      ind: 3,
      nm: "LeftLeg",
      parent: rootId,
      op,
      leaves: lleg,
      pivot: [llb.maxX - 25, llb.minY + 18],
      rotKeys: [[0, 16], [0.36, -18], [0.72, 16]],
    }),
    makeShapeLayer({
      ind: 4,
      nm: "LeftArm",
      parent: rootId,
      op,
      leaves: larm,
      pivot: [lb.maxX - 15, lb.maxY - 22],
      rotKeys: [[0, -13], [0.36, 15], [0.72, -13]],
    }),
    makeShapeLayer({
      ind: 5,
      nm: "RightArm",
      parent: rootId,
      op,
      leaves: rarm,
      pivot: [rb.minX + 20, rb.maxY - 22],
      rotKeys: [[0, 10], [0.36, -7], [0.72, 10]],
    }),
    makeShapeLayer({ ind: 6, nm: "Jar", parent: rootId, op, leaves: jar, pivot: jPivot }),
  ];

  return buildLottie("relly-running", dur, layers);
}

function buildTraining(leaves) {
  const dur = 1.6;
  const op = Math.round(dur * FPS);
  const bodyId = 1;

  const feet = leaves.filter((l) => l.ancestors.includes("lfoot") || l.ancestors.includes("rfoot"));
  const arms = leaves.filter((l) => l.ancestors.includes("larm"));
  const sweat = leaves.filter((l) => l.ancestors.includes("Layer4"));
  const jarAndFace = leaves.filter(
    (l) => !l.ancestors.includes("lfoot") && !l.ancestors.includes("rfoot") && !l.ancestors.includes("larm") && !l.ancestors.includes("Layer4")
  );

  const jb = mergeBboxes(jarAndFace);
  const jPivot = [(jb.minX + jb.maxX) / 2, jb.maxY];
  const ab = mergeBboxes(arms);
  const sb = mergeBboxes(sweat);

  const layers = [
    makeNullLayer({
      ind: bodyId,
      nm: "UpperBody",
      op,
      pivot: jPivot,
      posKeys: [[0, [-6, 8]], [0.4, [0, -12]], [0.8, [6, 8]], [1.2, [0, -12]], [1.6, [-6, 8]]],
      scaleKeys: [[0, [1.03, 0.96]], [0.4, [0.98, 1.03]], [0.8, [1.03, 0.96]], [1.2, [0.98, 1.03]], [1.6, [1.03, 0.96]]],
      rotKeys: [[0, -1.5], [0.8, 1.5], [1.6, -1.5]],
    }),
    makeShapeLayer({ ind: 2, nm: "Feet", op, leaves: feet, pivot: jPivot }),
    makeShapeLayer({ ind: 3, nm: "Jar", parent: bodyId, op, leaves: jarAndFace, pivot: jPivot }),
    makeShapeLayer({
      ind: 4,
      nm: "ArmsPaddle",
      parent: bodyId,
      op,
      leaves: arms,
      pivot: [ab.minX + 60, ab.maxY - 40],
      rotKeys: [[0, -3.5], [0.4, 4], [0.8, -3], [1.2, 4.5], [1.6, -3.5]],
    }),
    makeShapeLayer({
      ind: 5,
      nm: "Sweat",
      parent: bodyId,
      op,
      leaves: sweat,
      pivot: [(sb.minX + sb.maxX) / 2, sb.minY],
      scaleKeys: [[0, [1, 1]], [0.8, [1.12, 1.15]], [1.6, [1, 1]]],
    }),
  ];

  return buildLottie("relly-training", dur, layers);
}

function buildConfused(leaves) {
  const dur = 2.8;
  const op = Math.round(dur * FPS);
  const bodyId = 1;

  const qMark = leaves.filter((l) => l.bbox.minX > 700 && l.bbox.maxY < 400);
  const qSet = new Set(qMark);
  const feet = leaves.filter((l) => l.ancestors.includes("rfoot") || l.ancestors.includes("lfoot"));
  const larm = leaves.filter((l) => l.ancestors.includes("larm"));
  const face = leaves.filter((l) => l.ancestors.includes("face"));
  const eye1 = face[0];
  const eye2 = face[1];
  const rarm = leaves.filter((l) => l.ancestors.includes("rarm"));
  const bodyRest = leaves.filter(
    (l) => !qSet.has(l) && !l.ancestors.includes("rfoot") && !l.ancestors.includes("lfoot") && !l.ancestors.includes("larm") && !l.ancestors.includes("rarm") && l !== eye1 && l !== eye2
  );

  const jb = mergeBboxes(bodyRest);
  const jPivot = [(jb.minX + jb.maxX) / 2, jb.maxY];
  const lb = mergeBboxes(larm);
  const qb = mergeBboxes(qMark);

  const layers = [
    makeNullLayer({
      ind: bodyId,
      nm: "UpperBody",
      op,
      pivot: jPivot,
      posKeys: [[0, [0, 0]], [0.75, [0, -5]], [1.55, [0, 0]], [2.8, [0, 0]]],
      rotKeys: [[0, 0], [0.45, 2.8], [1.55, 2.8], [2.15, 0], [2.8, 0]],
    }),
    makeShapeLayer({ ind: 2, nm: "Feet", op, leaves: feet, pivot: jPivot }),
    makeShapeLayer({
      ind: 3,
      nm: "LeftArmScratch",
      parent: bodyId,
      op,
      leaves: larm,
      pivot: [lb.maxX - 30, lb.maxY - 25],
      rotKeys: [[0, 0], [0.35, 0], [0.58, 4], [0.8, -1.8], [1.04, 4], [1.28, -1.2], [1.5, 0], [2.8, 0]],
    }),
    makeShapeLayer({ ind: 4, nm: "Jar", parent: bodyId, op, leaves: bodyRest, pivot: jPivot }),
    ...[eye1, eye2].filter(Boolean).map((eye, idx) => {
      const box = eye.bbox;
      return makeShapeLayer({
        ind: 5 + idx,
        nm: `Eye${idx + 1}`,
        parent: bodyId,
        op,
        leaves: [eye],
        pivot: [(box.minX + box.maxX) / 2, (box.minY + box.maxY) / 2],
        scaleKeys: blinkScaleKeys(2.18, dur),
      });
    }),
    makeShapeLayer({ ind: 7, nm: "RightArmPaddle", parent: bodyId, op, leaves: rarm, pivot: jPivot }),
    makeShapeLayer({
      ind: 8,
      nm: "QuestionMark",
      op,
      leaves: qMark,
      pivot: [(qb.minX + qb.maxX) / 2, (qb.minY + qb.maxY) / 2],
      posKeys: [[0, [0, 0]], [0.7, [0, -14]], [1.4, [0, -4]], [2.1, [0, -10]], [2.8, [0, 0]]],
      rotKeys: [[0, 0], [0.7, 4.5], [1.6, -3], [2.8, 0]],
    }),
  ];

  return buildLottie("relly-confused", dur, layers);
}

function buildTired(leaves) {
  const dur = 3.0;
  const op = Math.round(dur * FPS);
  const bodyId = 1;

  const feet = leaves.filter((l) => l.ancestors.includes("lfoot") || l.ancestors.includes("rfoot") || l.ancestors.includes("rfoot1"));
  const groundedPaddle = leaves.filter((l) => l.ancestors.includes("Layer2"));
  const mouth = leaves.filter((l) => l.ancestors.includes("Layer6"));
  const sweat = leaves.filter((l) => l.ancestors.includes("Layer4"));
  const excluded = new Set([...feet, ...groundedPaddle, ...mouth, ...sweat]);
  const upperRest = leaves.filter((l) => !excluded.has(l));

  const jb = mergeBboxes(upperRest);
  const jPivot = [(jb.minX + jb.maxX) / 2, jb.maxY];
  const mb = mergeBboxes(mouth);
  const sb = mergeBboxes(sweat);

  const layers = [
    makeNullLayer({
      ind: bodyId,
      nm: "UpperBody",
      op,
      pivot: jPivot,
      posKeys: [[0, [0, 0]], [0.75, [0, 10]], [1.5, [0, -4]], [2.25, [0, 10]], [3.0, [0, 0]]],
      scaleKeys: [[0, [1, 1]], [0.75, [1.035, 0.96]], [1.5, [0.99, 1.015]], [2.25, [1.035, 0.96]], [3.0, [1, 1]]],
    }),
    makeShapeLayer({ ind: 2, nm: "Feet", op, leaves: feet, pivot: jPivot }),
    makeShapeLayer({ ind: 3, nm: "JarAndArms", parent: bodyId, op, leaves: upperRest, pivot: jPivot }),
    makeShapeLayer({ ind: 4, nm: "GroundedPaddle", op, leaves: groundedPaddle, pivot: jPivot }),
    makeShapeLayer({
      ind: 5,
      nm: "PantingMouth",
      parent: bodyId,
      op,
      leaves: mouth,
      pivot: [(mb.minX + mb.maxX) / 2, (mb.minY + mb.maxY) / 2],
      scaleKeys: [[0, [1, 1]], [0.75, [1.04, 1.08]], [1.5, [0.98, 0.96]], [2.25, [1.04, 1.08]], [3.0, [1, 1]]],
    }),
    makeShapeLayer({
      ind: 6,
      nm: "SweatDrop",
      parent: bodyId,
      op,
      leaves: sweat,
      pivot: [(sb.minX + sb.maxX) / 2, sb.minY],
      posKeys: [[0, [0, 0]], [2.3, [0, 38]], [2.45, [0, 0]], [3.0, [0, 0]]],
      opacityKeys: [[0, 100], [1.75, 100], [2.3, 0], [2.45, 0], [2.85, 100], [3.0, 100]],
    }),
  ];

  return buildLottie("relly-tired", dur, layers);
}

function buildSad(leaves) {
  const dur = 3.2;
  const op = Math.round(dur * FPS);
  const bodyId = 1;

  const feet = leaves.filter((l) => l.ancestors.includes("lfoot") || l.ancestors.includes("rfoot"));
  const paddle = leaves.filter((l) => l.ancestors.includes("paddle"));
  const larm = leaves.filter((l) => l.ancestors.includes("larm"));
  const tear = leaves.filter((l) => l.ancestors.includes("Layer4"));
  const excluded = new Set([...feet, ...paddle, ...larm, ...tear]);
  const upperRest = leaves.filter((l) => !excluded.has(l));

  const jb = mergeBboxes(upperRest);
  const jPivot = [(jb.minX + jb.maxX) / 2, jb.maxY];
  const pb = mergeBboxes(paddle);
  const tb = mergeBboxes(tear);

  const layers = [
    makeNullLayer({
      ind: bodyId,
      nm: "UpperBody",
      op,
      pivot: jPivot,
      posKeys: [[0, [0, 0]], [0.95, [0, -4]], [2.1, [0, 12]], [3.2, [0, 0]]],
      scaleKeys: [[0, [1, 1]], [0.95, [0.99, 1.015]], [2.1, [1.025, 0.97]], [3.2, [1, 1]]],
      rotKeys: [[0, 0], [2.1, 1.5], [3.2, 0]],
    }),
    makeShapeLayer({ ind: 2, nm: "Feet", op, leaves: feet, pivot: jPivot }),
    makeShapeLayer({ ind: 3, nm: "JarAndFace", parent: bodyId, op, leaves: upperRest, pivot: jPivot }),
    makeShapeLayer({
      ind: 4,
      nm: "DroopingPaddle",
      parent: bodyId,
      op,
      leaves: paddle,
      pivot: [pb.minX + 30, pb.minY + 30],
      rotKeys: [[0, 0], [2.1, -3.5], [3.2, 0]],
    }),
    makeShapeLayer({ ind: 5, nm: "LeftArm", parent: bodyId, op, leaves: larm, pivot: jPivot }),
    makeShapeLayer({
      ind: 6,
      nm: "Teardrop",
      parent: bodyId,
      op,
      leaves: tear,
      pivot: [(tb.minX + tb.maxX) / 2, tb.minY],
      posKeys: [[0, [0, 0]], [0.7, [0, 4]], [2.35, [0, 44]], [2.5, [0, 0]], [3.2, [0, 0]]],
      scaleKeys: [[0, [0.75, 0.75]], [0.7, [1.05, 1.08]], [2.3, [0.95, 1]], [2.5, [0.75, 0.75]], [3.2, [0.75, 0.75]]],
      opacityKeys: [[0, 100], [1.75, 100], [2.35, 0], [2.55, 0], [3.05, 100], [3.2, 100]],
    }),
  ];

  return buildLottie("relly-sad", dur, layers);
}

// ---------------------------------------------------------------------------
// 5. Minimal standard ZIP builder for dotLottie (.lottie) archives
// ---------------------------------------------------------------------------

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function buildZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const { name, data } of entries) {
    const nameBuf = Buffer.from(name, "utf8");
    const rawBuf = Buffer.isBuffer(data) ? data : Buffer.from(data, "utf8");
    const compBuf = zlib.deflateRawSync(rawBuf, { level: 9 });
    const crc = crc32(rawBuf);

    // Local file header (30 bytes)
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4); // version needed
    lh.writeUInt16LE(0, 6); // flags
    lh.writeUInt16LE(8, 8); // compression: deflate
    lh.writeUInt16LE(0, 10); // mod time
    lh.writeUInt16LE(0, 12); // mod date
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(compBuf.length, 18);
    lh.writeUInt32LE(rawBuf.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28); // extra length
    localParts.push(lh, nameBuf, compBuf);

    // Central directory header (46 bytes)
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4); // version made by
    ch.writeUInt16LE(20, 6); // version needed
    ch.writeUInt16LE(0, 8); // flags
    ch.writeUInt16LE(8, 10); // compression: deflate
    ch.writeUInt16LE(0, 12);
    ch.writeUInt16LE(0, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(compBuf.length, 20);
    ch.writeUInt32LE(rawBuf.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    centralParts.push(ch, nameBuf);

    offset += 30 + nameBuf.length + compBuf.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

// ---------------------------------------------------------------------------
// 6. Run generator for all 10 poses -> public/mascot-lottie/<pose>.lottie
// ---------------------------------------------------------------------------

const LOOP_POSES = new Set(["running", "training", "confused", "tired", "sad"]);

const BUILDERS = {
  short: buildShort,
  wave: buildWave,
  peek: buildPeek,
  celebrate: buildCelebrate,
  hyped: buildHyped,
  running: buildRunning,
  training: buildTraining,
  confused: buildConfused,
  tired: buildTired,
  sad: buildSad,
};

fs.mkdirSync(OUT_DIR, { recursive: true });

// Remove any stale raw .json files so public/mascot-lottie/ stays cleanly .lottie-only
for (const f of fs.readdirSync(OUT_DIR)) {
  if (f.endsWith(".json")) fs.unlinkSync(path.join(OUT_DIR, f));
}

for (const [pose, builder] of Object.entries(BUILDERS)) {
  const svgPath = path.join(SVG_DIR, `${pose}.svg`);
  const svgText = fs.readFileSync(svgPath, "utf8");
  const leaves = extractSvgShapes(svgText);
  const lottie = builder(leaves);
  const jsonText = JSON.stringify(lottie);
  const manifest = JSON.stringify({
    version: "1.0",
    author: "Pickleball Matchmaker",
    generator: "generate-mascot-lottie",
    animations: [
      {
        id: pose,
        speed: 1,
        themeColor: "#ffffff",
        loop: LOOP_POSES.has(pose),
      },
    ],
  });

  const dotLottie = buildZip([
    { name: "manifest.json", data: manifest },
    { name: `animations/${pose}.json`, data: jsonText },
  ]);

  const outPath = path.join(OUT_DIR, `${pose}.lottie`);
  fs.writeFileSync(outPath, dotLottie);
  console.log(
    `${pose}.lottie: ${leaves.length} shapes, ${lottie.layers.length} layers, ${(dotLottie.length / 1024).toFixed(1)} KB (from ${(jsonText.length / 1024).toFixed(1)} KB JSON)`
  );
}
