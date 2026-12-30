// Obstacle and decor placement: sized obstacles, footprint/mask tests and the gap rule (two obstacles either touch inside one
// group or stand at least MAP_RULES.minGap apart, so a mech never wedges).
import { WORLDGEN, OBSTACLE_SIZE, FLOOR_KINDS, DECOR_SCALE } from '../../config/worldgen.js';
import { MAP_RULES } from '../../config/maps.js';
import { OBSTACLE_SHAPES, STYLES } from '../../config/catalog.js';
import { objDist, extents } from '../../core/geom.js';
import { stampObject } from './grid.js';
import { M, outside } from './context.js';
import { occInsert, occNear } from './occupancy.js';

/** Where a thing may stand (opts of place and canPlace): off the roads, or on them too; never in water or on ground kept free. */
export const OFF_ROAD = { forbid: M.WATER | M.ROAD | M.KEEP };
export const ANYWHERE = { forbid: M.WATER | M.KEEP };

// ---------- shape distances ----------

function corners(o) {
  const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0), out = [];
  for (const [u, v] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) out.push([o.x + c * u * o.hw - s * v * o.hh, o.y + s * u * o.hw + c * v * o.hh]);
  return out;
}

/** True if two oriented boxes overlap (separating axis test). */
function boxesOverlap(a, b) {
  for (const o of [a, b]) {
    for (const ang of [o.rot || 0, (o.rot || 0) + Math.PI / 2]) {
      const ax = Math.cos(ang), ay = Math.sin(ang);
      const proj = (q) => Math.abs(Math.cos(q.rot || 0) * ax + Math.sin(q.rot || 0) * ay) * q.hw
        + Math.abs(-Math.sin(q.rot || 0) * ax + Math.cos(q.rot || 0) * ay) * q.hh;
      if (Math.abs((b.x - a.x) * ax + (b.y - a.y) * ay) > proj(a) + proj(b)) return false;
    }
  }
  return true;
}

/** Distance between two footprints (<= 0 when they overlap). */
export function shapeGap(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') return Math.hypot(a.x - b.x, a.y - b.y) - a.r - b.r;
  if (a.shape === 'circle') return objDist(b, a.x, a.y) - a.r;
  if (b.shape === 'circle') return objDist(a, b.x, b.y) - b.r;
  if (boxesOverlap(a, b)) return -1;
  let m = Infinity;
  for (const [x, y] of corners(a)) m = Math.min(m, objDist(b, x, y));
  for (const [x, y] of corners(b)) m = Math.min(m, objDist(a, x, y));
  return m;
}

// ---------- obstacles ----------

const pickRange = (rng, v) => (Array.isArray(v) ? rng.range(v[0], v[1]) : v);

/**
 * A new obstacle (not placed) of `kind`: spec {x, y, rot?, r? | hw?, hh?, height?, style?, shots?, group?} with missing sizes
 * picked from OBSTACLE_SIZE. Unknown styles are dropped. How much it takes and whether it blows up is OBSTACLE_TUNING's business
 * (sim/terrain/destruction.js, when the finished map is indexed).
 */
export function makeObstacle(ctx, kind, spec) {
  const size = OBSTACLE_SIZE[kind], shape = OBSTACLE_SHAPES[kind], rng = ctx.rng;
  const o = { id: -1, kind, shape, x: spec.x, y: spec.y, rot: spec.rot ?? (shape === 'circle' ? rng.next() * Math.PI * 2 : 0),
    height: spec.height ?? pickRange(rng, size.h), blocksShots: spec.shots ?? size.shots ?? true, base: 0 };
  if (shape === 'circle') o.r = spec.r ?? pickRange(rng, size.r);
  else { o.hw = spec.hw ?? pickRange(rng, size.hw); o.hh = spec.hh ?? pickRange(rng, size.hh); }
  if (spec.style && STYLES[kind]?.includes(spec.style)) o.style = spec.style;
  if (FLOOR_KINDS.includes(kind)) o.floors = Math.max(1, Math.round(o.height / WORLDGEN.floorHeight));
  if (spec.fuel) o.fuel = spec.fuel;
  if (spec.vital) o.vital = true;
  if (spec.crest !== undefined) o.crest = spec.crest;
  o.group = spec.group ?? 0;
  return o;
}

/**
 * Can `o` be placed? opts: forbid (mask bits under the footprint), margin (footprint growth for the mask test), gap (gap rule
 * distance, default MAP_RULES.minGap), outside (may leave the arena edge), ignore (Set of obstacles to skip).
 */
export function canPlace(ctx, o, opts = {}) {
  const [ex, ey] = extents(o), g = ctx.grid, edge = opts.outside ? -Infinity : WORLDGEN.edge;
  if (o.x - ex < Math.max(edge, g.x0 + g.cell) || o.y - ey < Math.max(edge, g.y0 + g.cell)) return why(ctx, o, 'edge');
  if (o.x + ex > Math.min(ctx.w - edge, g.x0 + (g.cols - 2) * g.cell) || o.y + ey > Math.min(ctx.h - edge, g.y0 + (g.rows - 2) * g.cell)) {
    return why(ctx, o, 'edge');
  }
  const forbid = opts.forbid ?? (M.WATER | M.ROAD | M.KEEP);
  if (forbid) {
    let bad = 0;
    stampObject(g, o, Math.max(opts.margin ?? 0, g.cell * WORLDGEN.maskReach), (i) => { bad |= ctx.mask[i] & forbid; });
    if (bad) return why(ctx, o, 'mask' + bad);
  }
  const far = outside(ctx, o.x, o.y) > WORLDGEN.outsideFree + Math.max(ex, ey);
  const gap = far ? WORLDGEN.outsideGap : opts.gap ?? MAP_RULES.minGap;
  const hit = occNear(ctx.occ, o, gap, (p) => {
    if (opts.ignore?.has(p)) return false;
    if (o.group && p.group === o.group) return false;
    if (shapeGap(o, p) < gap) { ctx.lastHit = p; return true; }
    return false;
  });
  return hit ? why(ctx, o, 'gap:' + ctx.lastHit.kind) : true;
}

/** Debug tally of placement failures (ctx.why[kind:reason]). */
function why(ctx, o, reason) {
  if (ctx.why) {
    const k = o.kind + ':' + reason;
    ctx.why[k] = (ctx.why[k] || 0) + 1;
    if (!['tree', 'bush', 'rock'].includes(o.kind)) (ctx.why._fails ??= []).push([Math.round(o.x), Math.round(o.y), o.kind, reason]);
  }
  return false;
}

/** Add an obstacle to the map without tests (fixed pieces, outside scenery). */
export function commitObstacle(ctx, o) {
  ctx.obstacles.push(o);
  occInsert(ctx.occ, o);
  return o;
}

/** Make and place a single obstacle if it passes canPlace; returns it or null. */
export function place(ctx, kind, spec, opts) {
  const o = makeObstacle(ctx, kind, spec);
  return canPlace(ctx, o, opts) ? commitObstacle(ctx, o) : null;
}

/** All-or-nothing set of obstacles and decor sharing one group. */
export function compound(ctx) {
  const group = ctx.groupSeq++;
  return {
    group, parts: [], decor: [],
    add(kind, spec) { const o = makeObstacle(ctx, kind, { ...spec, group }); this.parts.push(o); return o; },
    deco(kind, x, y, rot = 0, extra = {}) { this.decor.push(makeDecor(ctx, kind, x, y, rot, extra)); },
  };
}

/** Place every part of a compound if all pass canPlace (tested against the map, not each other). */
export function commitCompound(ctx, c, opts) {
  if (!c.parts.every((o) => canPlace(ctx, o, opts))) return false;
  c.parts.forEach((o) => commitObstacle(ctx, o));
  ctx.decor.push(...c.decor);
  return true;
}

// ---------- decor ----------

/** A decor item with its scale picked from DECOR_SCALE (extra may set len, style, scale, keep). */
function makeDecor(ctx, kind, x, y, rot = 0, extra = {}) {
  const s = DECOR_SCALE[kind];
  return { kind, x, y, rot, scale: extra.scale ?? ctx.rng.range(s[0], s[1]), ...extra };
}

/** Strew n things of these decor kinds within hw, hh of (x, y). */
export function strew(ctx, kinds, n, x, y, hw, hh) {
  const rng = ctx.rng;
  for (let k = 0; k < n; k++) addDecor(ctx, rng.pick(kinds), x + rng.range(-hw, hw), y + rng.range(-hh, hh), rng.next() * Math.PI * 2);
}

/** Push a decor item. */
export function addDecor(ctx, kind, x, y, rot = 0, extra = {}) {
  const d = makeDecor(ctx, kind, x, y, rot, extra);
  ctx.decor.push(d);
  return d;
}
