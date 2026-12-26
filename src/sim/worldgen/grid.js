// Grid helpers for world generation: cell ranges, rectangle/segment/oriented-box stamping over {x0, y0, cell, cols, rows}.
// Generators here and in the pipeline steps are step generators (core/tasks.js): they yield where the page may take a turn.
import { SLICE } from '../../config/game.js';
import { clamp } from '../../core/math.js';
import { closestOnSeg, shapeDist } from '../../core/geom.js';

/** Places and sizes in a finished map are kept to a tenth of a unit. */
export const round1 = (v) => Math.round(v * 10) / 10;

/** Clamped cell index range [c0, r0, c1, r1] covering the world rectangle. */
function cellRange(g, x0, y0, x1, y1) {
  return [
    clamp(Math.ceil((x0 - g.x0) / g.cell), 0, g.cols - 1), clamp(Math.ceil((y0 - g.y0) / g.cell), 0, g.rows - 1),
    clamp(Math.floor((x1 - g.x0) / g.cell), 0, g.cols - 1), clamp(Math.floor((y1 - g.y0) / g.cell), 0, g.rows - 1),
  ];
}

/** Call fn(i, x, y) for the cell centres c0 .. c1 of row r. */
function eachInRow(g, r, c0, c1, fn) {
  const y = g.y0 + r * g.cell;
  for (let c = c0, i = r * g.cols + c0; c <= c1; c++, i++) fn(i, g.x0 + c * g.cell, y);
}

/** Call fn(i, x, y) for every cell centre inside the world rectangle. */
function eachCell(g, x0, y0, x1, y1, fn) {
  const [c0, r0, c1, r1] = cellRange(g, x0, y0, x1, y1);
  for (let r = r0; r <= r1; r++) eachInRow(g, r, c0, c1, fn);
}

/** eachCell as a step generator (pauses every few rows). */
export function* eachCellSteps(g, x0, y0, x1, y1, fn) {
  const [c0, r0, c1, r1] = cellRange(g, x0, y0, x1, y1);
  for (let r = r0; r <= r1; r++) {
    eachInRow(g, r, c0, c1, fn);
    if (r % SLICE.rows === 0) yield;
  }
}

/** eachCellSteps over the whole grid. */
export const everyCell = (g, fn) => eachCellSteps(g, g.x0, g.y0, Infinity, Infinity, fn);

/** Call fn(i, d, qx, qy, t) for cells within r of segment a-b (d distance, q closest point, t along 0..1). */
export function stampSegment(g, ax, ay, bx, by, r, fn) {
  const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy, r2 = r * r;
  const [c0, r0, c1, r1] = cellRange(g, Math.min(ax, bx) - r, Math.min(ay, by) - r, Math.max(ax, bx) + r, Math.max(ay, by) + r);
  for (let row = r0; row <= r1; row++) {
    const y = g.y0 + row * g.cell;
    for (let c = c0, i = row * g.cols + c0; c <= c1; c++, i++) {
      const x = g.x0 + c * g.cell;
      let t = l2 > 0 ? ((x - ax) * dx + (y - ay) * dy) / l2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + dx * t, qy = ay + dy * t, d2 = (x - qx) * (x - qx) + (y - qy) * (y - qy);
      if (d2 <= r2) fn(i, Math.sqrt(d2), qx, qy, t);
    }
  }
}

/** Call fn(i, sd) for cells whose signed distance sd to the oriented box or circle is <= margin. */
export function stampShape(g, x, y, rot, hw, hh, r, margin, fn) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const ex = r > 0 ? r : Math.abs(c) * hw + Math.abs(s) * hh, ey = r > 0 ? r : Math.abs(s) * hw + Math.abs(c) * hh;
  eachCell(g, x - ex - margin, y - ey - margin, x + ex + margin, y + ey + margin, (i, px, py) => {
    const sd = shapeDist(x, y, c, s, hw, hh, r, px, py);
    if (sd <= margin) fn(i, sd);
  });
}

/** Call fn(i, sd) for cells near an obstacle-like object {shape, x, y, rot, r | hw, hh}. */
export function stampObject(g, o, margin, fn) {
  if (o.shape === 'circle') stampShape(g, o.x, o.y, 0, 0, 0, o.r, margin, fn);
  else stampShape(g, o.x, o.y, o.rot || 0, o.hw, o.hh, 0, margin, fn);
}

/** Polyline length and cumulative distances. */
export function polyLength(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return cum;
}

/** Point and unit tangent at distance s along a polyline (cum from polyLength). */
export function alongPoly(pts, cum, s) {
  let i = 1;
  while (i < pts.length - 1 && cum[i] < s) i++;
  const a = pts[i - 1], b = pts[i], seg = cum[i] - cum[i - 1] || 1, t = clamp((s - cum[i - 1]) / seg, 0, 1);
  return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t, tx: (b[0] - a[0]) / seg, ty: (b[1] - a[1]) / seg };
}

/** Distance from (x, y) to a polyline. */
export function polyDist(pts, x, y) {
  let m = Infinity;
  for (let i = 1; i < pts.length; i++) {
    const [qx, qy] = closestOnSeg(x, y, pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1]);
    m = Math.min(m, Math.hypot(x - qx, y - qy));
  }
  return m;
}

/** Resample a polyline every `step` units (keeps both ends). */
export function resample(pts, step) {
  const cum = polyLength(pts), total = cum[cum.length - 1], n = Math.max(1, Math.round(total / step)), out = [];
  for (let k = 0; k <= n; k++) {
    const p = alongPoly(pts, cum, (k / n) * total);
    out.push([p.x, p.y]);
  }
  return out;
}

/** Chaikin corner cutting (keeps the end points). */
export function chaikin(pts, passes) {
  let p = pts;
  for (let k = 0; k < passes && p.length > 2; k++) {
    const out = [p[0]];
    for (let i = 0; i < p.length - 1; i++) {
      const [ax, ay] = p[i], [bx, by] = p[i + 1];
      out.push([ax * 0.75 + bx * 0.25, ay * 0.75 + by * 0.25], [ax * 0.25 + bx * 0.75, ay * 0.25 + by * 0.75]);
    }
    out.push(p[p.length - 1]);
    p = out;
  }
  return p;
}
