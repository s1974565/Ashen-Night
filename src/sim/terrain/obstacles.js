// The obstacle index: every obstacle owns a slot in a flat typed-array geometry table and is registered in a bucket index (CSR
// with live counts), so lookups stay O(1) and a destroyed obstacle leaves its buckets without a rebuild. Obstacle ids are stable
// and never reused.
import { MAP_RULES } from '../../config/index.js';
import { shapeDist } from '../../core/geom.js';

export const G = 9; // geometry stride: x, y, cos, sin, hw, hh, r (circle radius, 0 for boxes), blocksShots, height

// ---------- geometry ----------

export const geoDist = (g, i, x, y) => shapeDist(g[i], g[i + 1], g[i + 2], g[i + 3], g[i + 4], g[i + 5], g[i + 6], x, y);

/** Half extents of the axis-aligned box around geometry slot i. */
export function geoExtents(g, i) {
  if (g[i + 6] > 0) return [g[i + 6], g[i + 6]];
  const c = Math.abs(g[i + 2]), s = Math.abs(g[i + 3]);
  return [c * g[i + 4] + s * g[i + 5], s * g[i + 4] + c * g[i + 5]];
}

const SPAN = [0, 0]; // segSpan's answer (reused)

/** The part [from, to] of segment (x0,y0)-(x1,y1), as shares of it, that lies over obstacle i, or null. Box: slab clip in local space. */
export function segSpan(g, i, x0, y0, x1, y1) {
  const ox = g[i], oy = g[i + 1], r = g[i + 6];
  let t0 = 0, t1 = 1;
  if (r > 0) {
    const dx = x1 - x0, dy = y1 - y0, fx = x0 - ox, fy = y0 - oy, a = dx * dx + dy * dy, b = fx * dx + fy * dy, c = fx * fx + fy * fy - r * r;
    if (a < 1e-9) return c <= 0 ? span(0, 1) : null;
    const q = b * b - a * c;
    if (q < 0) return null;
    t0 = Math.max(0, (-b - Math.sqrt(q)) / a);
    t1 = Math.min(1, (-b + Math.sqrt(q)) / a);
    return t0 > t1 ? null : span(t0, t1);
  }
  const c = g[i + 2], s = g[i + 3], hw = g[i + 4], hh = g[i + 5];
  const ax = (x0 - ox) * c + (y0 - oy) * s, ay = (y0 - oy) * c - (x0 - ox) * s;
  const dx = (x1 - x0) * c + (y1 - y0) * s, dy = (y1 - y0) * c - (x1 - x0) * s;
  for (let k = 0; k < 2; k++) {
    const p = k ? ay : ax, d = k ? dy : dx, e = k ? hh : hw;
    if (Math.abs(d) < 1e-9) {
      if (p < -e || p > e) return null;
      continue;
    }
    const ta = (-e - p) / d, tb = (e - p) / d;
    t0 = Math.max(t0, Math.min(ta, tb));
    t1 = Math.min(t1, Math.max(ta, tb));
    if (t0 > t1) return null;
  }
  return span(t0, t1);
}

function span(from, to) {
  SPAN[0] = from;
  SPAN[1] = to;
  return SPAN;
}

// ---------- obstacle index ----------

/** Give every obstacle without a usable id a fresh one (existing ids are kept; duplicates get new ones). */
function ensureIds(obs) {
  let next = obs.reduce((m, o) => (Number.isInteger(o.id) && o.id >= m ? o.id + 1 : m), 0);
  const seen = new Set();
  for (const o of obs) {
    if (!Number.isInteger(o.id) || seen.has(o.id)) o.id = next++;
    seen.add(o.id);
  }
}

/** Bucket rectangle [c0, r0, c1, r1] covered by geometry slot `slot` grown by the index pad. */
function slotSpan(ix, slot) {
  const i = slot * G, [ex, ey] = geoExtents(ix.geo, i), e = ix.pad, cell = ix.cell;
  return [Math.max(0, Math.floor((ix.geo[i] - ex - e - ix.x0) / cell)), Math.max(0, Math.floor((ix.geo[i + 1] - ey - e - ix.y0) / cell)),
    Math.min(ix.cols - 1, Math.floor((ix.geo[i] + ex + e - ix.x0) / cell)), Math.min(ix.rows - 1, Math.floor((ix.geo[i + 1] + ey + e - ix.y0) / cell))];
}

/** Build the geometry table and bucket index for map.obstacles (slots follow array order; ids are left alone). */
export function indexObstacles(map) {
  const obs = map.obstacles;
  ensureIds(obs);
  const { indexCell: cell, indexPad: pad } = MAP_RULES;
  const geo = new Float64Array(obs.length * G);
  let minX = 0, minY = 0, maxX = map.arena.w, maxY = map.arena.h;
  obs.forEach((o, n) => {
    const box = o.shape === 'box', rot = o.rot || 0;
    geo.set([o.x, o.y, box ? Math.cos(rot) : 1, box ? Math.sin(rot) : 0, box ? o.hw : 0, box ? o.hh : 0, box ? 0 : o.r,
      o.blocksShots ? 1 : 0, o.height ?? 0], n * G);
    const [ex, ey] = geoExtents(geo, n * G);
    minX = Math.min(minX, o.x - ex); maxX = Math.max(maxX, o.x + ex);
    minY = Math.min(minY, o.y - ey); maxY = Math.max(maxY, o.y + ey);
  });
  const x0 = minX - pad, y0 = minY - pad;
  const cols = Math.ceil((maxX + pad - x0) / cell), rows = Math.ceil((maxY + pad - y0) / cell);
  const ix = { geo, cell, pad, x0, y0, cols, rows, start: new Int32Array(cols * rows + 1), count: new Int32Array(cols * rows),
    items: null, objs: obs.slice(), slotOf: new Map(obs.map((o, n) => [o.id, n])), alive: new Uint8Array(obs.length).fill(1),
    stamp: new Uint32Array(obs.length), scratch: new Int32Array(obs.length), tick: 0, log: [] };
  const each = (fn) => {
    for (let n = 0; n < obs.length; n++) {
      const [c0, r0, c1, r1] = slotSpan(ix, n);
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) fn(r * cols + c, n);
    }
  };
  each((k) => ix.count[k]++);
  for (let k = 0; k < cols * rows; k++) ix.start[k + 1] = ix.start[k] + ix.count[k];
  ix.items = new Int32Array(ix.start[cols * rows]);
  ix.count.fill(0);
  each((k, n) => { ix.items[ix.start[k] + ix.count[k]++] = n; });
  map.index = ix;
}

/** Take slot `slot` out of the index (its buckets drop it by swap-with-last) and log its footprint for nav. */
export function unindex(ix, slot) {
  const [c0, r0, c1, r1] = slotSpan(ix, slot);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const k = r * ix.cols + c, s = ix.start[k], e = s + ix.count[k] - 1;
      for (let j = s; j <= e; j++) if (ix.items[j] === slot) { ix.items[j] = ix.items[e]; ix.count[k]--; break; }
    }
  }
  ix.alive[slot] = 0;
  const i = slot * G, [ex, ey] = geoExtents(ix.geo, i);
  ix.log.push(ix.geo[i] - ex, ix.geo[i + 1] - ey, ix.geo[i] + ex, ix.geo[i + 1] + ey);
}

/** Put slot `slot` back in: the buckets still have the room it had. Logged for nav like its removal. */
export function reindex(ix, slot) {
  const [c0, r0, c1, r1] = slotSpan(ix, slot);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const k = r * ix.cols + c;
      ix.items[ix.start[k] + ix.count[k]++] = slot;
    }
  }
  ix.alive[slot] = 1;
  const i = slot * G, [ex, ey] = geoExtents(ix.geo, i);
  ix.log.push(ix.geo[i] - ex, ix.geo[i + 1] - ey, ix.geo[i] + ex, ix.geo[i + 1] + ey);
}

/** Bucket key containing (x, y), or -1 outside the indexed area. */
export function bucket(ix, x, y) {
  const c = Math.floor((x - ix.x0) / ix.cell), r = Math.floor((y - ix.y0) / ix.cell);
  return c < 0 || r < 0 || c >= ix.cols || r >= ix.rows ? -1 : r * ix.cols + c;
}

/** Collect the live slots registered in buckets overlapping the rectangle into ix.scratch (deduplicated); returns the count. */
export function gather(ix, x0, y0, x1, y1) {
  const tick = ++ix.tick, cell = ix.cell;
  const c0 = Math.max(0, Math.floor((x0 - ix.x0) / cell)), c1 = Math.min(ix.cols - 1, Math.floor((x1 - ix.x0) / cell));
  const r0 = Math.max(0, Math.floor((y0 - ix.y0) / cell)), r1 = Math.min(ix.rows - 1, Math.floor((y1 - ix.y0) / cell));
  let n = 0;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const k = r * ix.cols + c;
      for (let j = ix.start[k], e = j + ix.count[k]; j < e; j++) {
        const o = ix.items[j];
        if (ix.stamp[o] !== tick) { ix.stamp[o] = tick; ix.scratch[n++] = o; }
      }
    }
  }
  return n;
}

export const Q = { list: null, lo: 0, hi: 0 }; // scratch candidate range, reused so hot queries allocate nothing

/** Set Q to the slots that could touch a circle (x, y, r): one bucket when r <= pad, else a bucket rectangle. */
export function candidates(map, x, y, r) {
  const ix = map.index;
  if (r > ix.pad) {
    Q.list = ix.scratch; Q.lo = 0; Q.hi = gather(ix, x - r, y - r, x + r, y + r);
    return;
  }
  const k = bucket(ix, x, y);
  Q.list = ix.items;
  Q.lo = k < 0 ? 0 : ix.start[k];
  Q.hi = k < 0 ? 0 : ix.start[k] + ix.count[k];
}

/** Live obstacles whose footprint lies within r of (x, y), with their footprint distances (re-entrant: copies first). */
export function nearList(map, x, y, r) {
  const ix = map.index, g = ix.geo, n = gather(ix, x - r, y - r, x + r, y + r), out = [];
  for (let j = 0; j < n; j++) {
    const slot = ix.scratch[j], d = geoDist(g, slot * G, x, y);
    if (d <= r) out.push(ix.objs[slot], Math.max(0, d));
  }
  return out;
}

/** The live obstacle with this id, or null (destroyed or unknown). */
export function obstacleById(map, id) {
  const ix = map.index, slot = ix.slotOf.get(id);
  return slot !== undefined && ix.alive[slot] ? ix.objs[slot] : null;
}

/** Visit the footprints (AABB x0, y0, x1, y1) of obstacles removed since `cursor`; returns the new cursor (nav patches its grid). */
export function changesSince(map, cursor, fn) {
  const log = map.index.log;
  for (let j = cursor; j < log.length; j += 4) fn(log[j], log[j + 1], log[j + 2], log[j + 3]);
  return log.length;
}
