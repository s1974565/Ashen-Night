import type { Point } from '../../core/math.ts';
import type { Rng } from '../../core/rng.ts';
import type { Decor } from '../terrain.ts';
import type { Compound, Context, ObjectSpec, Placement, Scenery, Shape } from './types.ts';
// Obstacle and decor placement: sized obstacles, footprint/mask tests and the gap rule (two obstacles either touch inside one
// group or stand at least MAP_RULES.minGap apart, so a mech never wedges).
import { WORLDGEN, OBSTACLE_SIZE, FLOOR_KINDS, DECOR_SCALE } from '../../config/world/worldgen.ts';
import { MAP_RULES } from '../../config/world/maps.ts';
import { OBSTACLE_SHAPES, STYLES } from '../../config/world/catalog.ts';
import { objDist, extents } from '../../core/geom.ts';
import { stampObject } from './grid.ts';
import { MASK, outside } from './context.ts';
import { occInsert, occNear } from './occupancy.ts';

/** Where a thing may stand (opts of place and canPlace): off the roads, or on them too; never in water or on ground kept free. */
export const OFF_ROAD = { forbid: MASK.WATER | MASK.ROAD | MASK.KEEP };
export const ANYWHERE = { forbid: MASK.WATER | MASK.KEEP };

// ---------- shape distances ----------

type Box = Extract<Shape, { shape: 'box' }>;

function corners(candidate: Box) {
  const cosine = Math.cos(candidate.rot || 0), sine = Math.sin(candidate.rot || 0), out = [];
  for (const [offsetX, offsetY] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) out.push([
    candidate.x + cosine * offsetX * candidate.hw - sine * offsetY * candidate.hh,
    candidate.y + sine * offsetX * candidate.hw + cosine * offsetY * candidate.hh
  ]);
  return out;
}

/** True if two oriented boxes overlap (separating axis test). */
function boxesOverlap(first: Box, second: Box) {
  for (const candidate of [first, second]) {
    for (const ang of [candidate.rot || 0, (candidate.rot || 0) + Math.PI / 2]) {
      const ax = Math.cos(ang), ay = Math.sin(ang);
      const proj = (box: Box) => Math.abs(Math.cos(box.rot || 0) * ax + Math.sin(box.rot || 0) * ay) * box.hw
        + Math.abs(-Math.sin(box.rot || 0) * ax + Math.cos(box.rot || 0) * ay) * box.hh;
      if (Math.abs((second.x - first.x) * ax + (second.y - first.y) * ay) > proj(first) + proj(second)) return false;
    }
  }
  return true;
}

/** Distance between two footprints (<= 0 when they overlap). */
export function shapeGap(candidate: Shape, second: Shape) {
  if (candidate.shape === 'circle' && second.shape === 'circle') return Math.hypot(candidate.x - second.x, candidate.y - second.y) - candidate.r - second.r;
  if (candidate.shape === 'circle') return objDist(second, candidate.x, candidate.y) - candidate.r;
  if (second.shape === 'circle') return objDist(candidate, second.x, second.y) - second.r;
  if (boxesOverlap(candidate, second)) return -1;
  let middle = Infinity;
  for (const [positionX, positionY] of corners(candidate)) middle = Math.min(middle, objDist(second, positionX, positionY));
  for (const [positionX, positionY] of corners(second)) middle = Math.min(middle, objDist(candidate, positionX, positionY));
  return middle;
}

// ---------- obstacles ----------

function pickRange(rng: Rng, value: number | number[] | undefined) {
  if (value === undefined) throw new Error('Missing obstacle dimension');
  return Array.isArray(value) ? rng.range(value[0], value[1]) : value;
}

/**
 * A new obstacle (not placed) of `kind`: spec {x, y, rot?, r? | hw?, hh?, height?, style?, shots?, group?} with missing sizes
 * picked from OBSTACLE_SIZE. Unknown styles are dropped. How much it takes and whether it blows up is OBSTACLE_TUNING's business
 * (sim/terrain/destruction.ts, when the finished map is indexed).
 */
export function makeObstacle(context: Context, kind: string, spec: ObjectSpec): Scenery {
  const size = OBSTACLE_SIZE[kind], shape = OBSTACLE_SHAPES[kind], rng = context.rng;
  const common = {
    id: -1, kind, shape, x: spec.x, y: spec.y,
    rot: spec.rot ?? (shape === 'circle' ? rng.next() * Math.PI * 2 : 0),
    height: spec.height ?? pickRange(rng, size.h), blocksShots: spec.shots ?? size.shots ?? true, base: 0,
    group: spec.group ?? 0,
  };
  const scenery: Scenery = shape === 'circle'
    ? { ...common, shape, r: spec.r ?? pickRange(rng, size.r) }
    : { ...common, shape: 'box', hw: spec.hw ?? pickRange(rng, size.hw), hh: spec.hh ?? pickRange(rng, size.hh) };
  if (spec.style && STYLES[kind]?.includes(spec.style)) scenery.style = spec.style;
  if (FLOOR_KINDS.includes(kind)) scenery.floors = Math.max(1, Math.round(scenery.height / WORLDGEN.floorHeight));
  if (spec.fuel) scenery.fuel = spec.fuel;
  if (spec.vital) scenery.vital = true;
  if (spec.crest !== undefined) scenery.crest = spec.crest;
  return scenery;
}

/**
 * Can `o` be placed? opts: forbid (mask bits under the footprint), margin (footprint growth for the mask test), gap (gap rule
 * distance, default MAP_RULES.minGap), outside (may leave the arena edge), ignore (Set of obstacles to skip).
 */
export function canPlace(context: Context, candidate: Shape & { kind: string }, opts: Placement = {}) {
  const [ex, ey] = extents(candidate), layout = context.grid, edge = opts.outside ? -Infinity : WORLDGEN.edge;
  if (candidate.x - ex < Math.max(edge, layout.x0 + layout.cell) || candidate.y - ey < Math.max(edge, layout.y0 + layout.cell)) return why(context, candidate, 'edge');
  if (candidate.x + ex > Math.min(context.w - edge, layout.x0 + (layout.cols - 2) * layout.cell) || candidate.y + ey > Math.min(context.h - edge, layout.y0 + (layout.rows - 2) * layout.cell)) {
    return why(context, candidate, 'edge');
  }
  const forbid = opts.forbid ?? (MASK.WATER | MASK.ROAD | MASK.KEEP);
  if (forbid) {
    let bad = 0;
    stampObject(layout, candidate, Math.max(opts.margin ?? 0, layout.cell * WORLDGEN.maskReach), (index) => { bad |= context.mask[index] & forbid; });
    if (bad) return why(context, candidate, 'mask' + bad);
  }
  const far = outside(context, candidate.x, candidate.y) > WORLDGEN.outsideFree + Math.max(ex, ey);
  const gap = far ? WORLDGEN.outsideGap : opts.gap ?? MAP_RULES.minGap;
  const hit = occNear(context.occ, candidate, gap, (scenery) => {
    if (opts.ignore?.has(scenery)) return false;
    if (candidate.group && scenery.group === candidate.group) return false;
    if (shapeGap(candidate, scenery) < gap) { context.lastHit = scenery; return true; }
    return false;
  });
  return hit ? why(context, candidate, 'gap:' + context.lastHit!.kind) : true;
}

/** Debug tally of placement failures (ctx.why[kind:reason]). */
function why(context: Context, point: Point & { kind: string }, reason: string) {
  if (context.why) {
    const key = point.kind + ':' + reason;
    context.why[key] = (context.why[key] as number || 0) + 1;
    if (!['tree', 'bush', 'rock'].includes(point.kind)) (context.why._fails ??= []).push([Math.round(point.x), Math.round(point.y), point.kind, reason]);
  }
  return false;
}

/** Add an obstacle to the map without tests (fixed pieces, outside scenery). */
export function commitObstacle(context: Context, scenery: Scenery) {
  context.obstacles.push(scenery);
  occInsert(context.occ, scenery);
  return scenery;
}

/** Make and place a single obstacle if it passes canPlace; returns it or null. */
export function place(context: Context, kind: string, spec: ObjectSpec, opts?: Placement) {
  const scenery = makeObstacle(context, kind, spec);
  return canPlace(context, scenery, opts) ? commitObstacle(context, scenery) : null;
}

/** All-or-nothing set of obstacles and decor sharing one group. */
export function compound(context: Context): Compound {
  const group = context.groupSeq++;
  return {
    group, parts: [], decor: [],
    add(kind: string, spec: ObjectSpec) { const scenery = makeObstacle(context, kind, { ...spec, group }); this.parts.push(scenery); return scenery; },
    deco(kind: string, positionX: number, positionY: number, rot = 0, extra: Partial<Decor> = {}) { this.decor.push(makeDecor(context, kind, positionX, positionY, rot, extra)); },
  };
}

/** Place every part of a compound if all pass canPlace (tested against the map, not each other). */
export function commitCompound(context: Context, placement: Compound, opts?: Placement) {
  if (!placement.parts.every((scenery) => canPlace(context, scenery, opts))) return false;
  placement.parts.forEach((scenery) => commitObstacle(context, scenery));
  context.decor.push(...placement.decor);
  return true;
}

// ---------- decor ----------

/** A decor item with its scale picked from DECOR_SCALE (extra may set len, style, scale, keep). */
function makeDecor(context: Context, kind: string, positionX: number, positionY: number, rot = 0, extra: Partial<Decor> = {}) {
  const spot = DECOR_SCALE[kind];
  return { kind, x: positionX, y: positionY, rot, scale: extra.scale ?? context.rng.range(spot[0], spot[1]), ...extra };
}

/** Strew n things of these decor kinds within hw, hh of (x, y). */
export function strew(context: Context, kinds: readonly string[], count: number, positionX: number, positionY: number, hw: number, hh: number) {
  const rng = context.rng;
  for (let slot = 0; slot < count; slot++) addDecor(context, rng.pick(kinds), positionX + rng.range(-hw, hw), positionY + rng.range(-hh, hh), rng.next() * Math.PI * 2);
}

/** Push a decor item. */
export function addDecor(context: Context, kind: string, positionX: number, positionY: number, rot = 0, extra: Partial<Decor> = {}) {
  const definition = makeDecor(context, kind, positionX, positionY, rot, extra);
  context.decor.push(definition);
  return definition;
}
