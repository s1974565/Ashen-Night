// Generation context: grids (height, surface, water class, placement mask), anchors and their keep-outs, output lists.
import { chaikin } from '../../core/curve.js';
import { gapAt } from '../../core/capital.js';
import { WORLDGEN, BIOME_DEFS } from '../../config/worldgen.js';
import { CONVOY } from '../../config/convoy.js';
import { MAP_RULES } from '../../config/maps.js';
import { BASES } from '../../config/swarm.js';
import { NESTS } from '../../config/nests.js';
import { SURFACE_ID } from '../../config/catalog.js';
import { alongPoly, polyLength, resample, stampSegment } from './grid.js';
import { createOccupancy } from './occupancy.js';

const ROAD_PIECE = 160; // the convoy's road is kept clear in pieces of this length

/** Placement mask bits (ctx.mask, one byte per grid cell). */
export const M = { WATER: 1, DEEP: 2, ROAD: 4, KEEP: 8, FIELD: 16, PAVED: 32, BANK: 64, SITE: 128 };
/** Water class per cell (ctx.wclass). */
export const W = { NONE: 0, BANK: 1, SHALLOW: 2, DEEP: 3 };

/**
 * The convoy's road {pts: from border to border, blocks: for every heap on it {x, y, dx, dy (the way the road runs there), block (which of CONVOY.blocks)}}
 * from the way it is to take, [[x, y]..] in shares of the arena, always eastward.
 */
function convoyRoad(way, w) {
  const pts = resample(chaikin(way, CONVOY.smooth), 40), cum = polyLength(pts);
  const reach = (x) => cum[Math.max(1, pts.findIndex((p) => p[0] >= x * w))];
  const blocks = CONVOY.blocks.flatMap(({ at, heaps }, block) => Array.from({ length: heaps }, (_, k) => {
    const { x, y, tx, ty } = alongPoly(pts, cum, reach(at) + k * CONVOY.apart);
    return { x, y, dx: tx, dy: ty, block };
  }));
  return { pts, blocks };
}

/** Absolute anchors from fractions of the arena. */
function placeAnchors(def, w, h) {
  const at = (p) => [p[0] * w, p[1] * h];
  const a = {
    player: at(def.player), allies: (def.allies || []).map(at),
    bases: (def.bases || []).map(([x, y, size]) => [...at([x, y]).map(Math.round), size]),
  };
  if (def.structures) {
    a.structures = Object.fromEntries(Object.entries(def.structures).map(([k, p]) => [k, at(p)]));
    a.structure = Object.values(a.structures)[0];
  }
  if (def.rooms) a.rooms = def.rooms; // [[[x, y], radius], ...]
  if (def.nests) a.nests = def.nests.map((p) => [...at(p), ...p.slice(2)]); // [x, y, grade (NESTS)?]
  if (def.road) {
    a.road = convoyRoad(def.road.map(at), w);
    a.nests = a.road.blocks.map(({ x, y }) => [x, y]);
  }
  if (def.landing) a.landing = at(def.landing); // where the player comes down, when that is not where the place has been cleared for them
  if (def.again) a.again = at(def.again); // where whoever lost the night starts it once more
  if (def.bossSpawn) a.bossSpawn = at(def.bossSpawn);
  if (def.pickup) a.pickup = at(def.pickup); // where the carrier looks for a place in the end (sim/director/lift.js), not around the player
  return a;
}

/** Radius of the ground that stays clear around each kind of anchor. */
export const ANCHOR_CLEAR = {
  player: MAP_RULES.startClear, allies: MAP_RULES.allyClear, structures: MAP_RULES.structureClear, nests: MAP_RULES.nestClear, bossSpawn: MAP_RULES.bossClear,
};

/** Circles [x, y, r] around the anchors of the kinds that `radii` names: {kind: r}, usually ANCHOR_CLEAR with a step's own margins. */
export function anchorCircles(anchors, radii) {
  const points = { player: [anchors.player], allies: anchors.allies, structures: Object.values(anchors.structures ?? {}), nests: anchors.nests ?? [],
    bossSpawn: anchors.bossSpawn ? [anchors.bossSpawn] : [], bases: anchors.bases };
  return Object.entries(radii).flatMap(([kind, r]) => points[kind].map(([x, y]) => [x, y, r]));
}

/** Circles {x, y, r} of the ground that the swarm's bases cover. */
export const baseGround = ({ bases }) => bases.map(([x, y, size]) => ({ x, y, r: BASES.sizes[size].r }));

/** Keep-out capsules {ax, ay, bx, by, r} around the anchors and recipe clear circles. */
function keepouts(recipe, a, w, h) {
  const clear = (recipe.clear || []).map((c) => [c.at[0] * w, c.at[1] * h, c.r]);
  const graded = (a.nests ?? []).flatMap(([x, y, grade]) => (grade ? [[x, y, NESTS[grade].clear]] : []));
  const k = [...anchorCircles(a, ANCHOR_CLEAR), ...clear, ...graded].map(([x, y, r]) => ({ ax: x, ay: y, bx: x, by: y, r }));
  if (a.road) {
    const [[x0, y0]] = a.road.pts, [x1, y1] = a.road.pts.at(-1), way = [[x0 - WORLDGEN.margin, y0], ...resample(a.road.pts, ROAD_PIECE), [x1 + WORLDGEN.margin, y1]];
    for (let i = 1; i < way.length; i++) k.push({ ax: way[i - 1][0], ay: way[i - 1][1], bx: way[i][0], by: way[i][1], r: MAP_RULES.roadClear });
  }
  return k;
}

/** Keep a circle, or everything within r of the way from (x, y) to (bx, by), clear of what the later steps place. */
export function keepClear(ctx, x, y, r, bx = x, by = y) {
  ctx.keepouts.push({ ax: x, ay: y, bx, by, r });
  stampSegment(ctx.grid, x, y, bx, by, r + ctx.grid.cell * 0.75, (i) => { ctx.mask[i] |= M.KEEP; });
}

/** How many of something an arena gets when the reference arena has n of it: by its ground (perArea) or by its border (perEdge). */
export const perArea = (ctx, n) => Math.round((n * ctx.w * ctx.h) / WORLDGEN.refSide ** 2);
export const perEdge = (ctx, n) => Math.round((n * (ctx.w + ctx.h)) / (2 * WORLDGEN.refSide));

/** Fresh generation state for a recipe. */
export function createContext(recipe, rng, arena, mission) {
  const { w, h } = arena, { cell, margin } = WORLDGEN, toCity = Math.sin(mission.capital?.az ?? 0) > 0.7 && !recipe.apart, onward = toCity || recipe.special?.valley?.lake ? WORLDGEN.onward : 0;
  const cols = Math.ceil((w + 2 * margin) / cell) + 1, rows = Math.ceil((h + 2 * margin + onward) / cell) + 1, n = cols * rows;
  const grid = { x0: -margin, y0: -margin, cell, cols, rows };
  const biome = BIOME_DEFS[recipe.biome];
  const anchors = placeAnchors(recipe.anchors, w, h);
  const { at, ...land } = recipe.special?.plateau ?? {};
  const ctx = {
    plateau: at ? { x: at[0] * w, y: at[1] * h, ...land } : null,
    rng, recipe, mission, w, h, grid, anchors, onward, // onward: how much farther the land goes on to the south, where the capital lies and something leads there, or where a lake does
    seed: rng.int(1, 1e9), biomeId: recipe.biome, biome,
    relief: { ...biome.relief, ...recipe.relief },
    height: new Float32Array(n), surface: new Uint8Array(n).fill(SURFACE_ID[biome.surface.base]), mask: new Uint8Array(n),
    wclass: new Uint8Array(n), lock: new Uint8Array(n), // lock: cells the slope clamp leaves alone (bridge decks)
    hgrid: null, wcone: new Float32Array(n).fill(Infinity), top: new Float32Array(n).fill(-Infinity), // wcone: water carve ceiling (river and lake beds and banks); top: height of the water that stands there
    keepouts: keepouts(recipe, anchors, w, h),
    sites: [], pads: [], legs: [], rivers: [], lakes: [], passes: [], exits: [], roads: [], bridges: [], zones: [], fields: [],
    why: recipe.debug ? {} : null, // placement failure tally for dev harnesses
    obstacles: [], decor: [], rubble: [], caches: [], emplacements: [], strongpoint: [], fixed: new Set(), occ: createOccupancy(), groupSeq: 1, forests: [], hills: [],
    mounds: [], heaps: [], craters: [],
    fort: null, // {x, y, r}: the ground of a fortress the convoy drives to (arrival.js)
  };
  ctx.hgrid = { ...grid, data: ctx.height };
  for (const k of ctx.keepouts) stampSegment(grid, k.ax, k.ay, k.bx, k.by, k.r + cell * 0.75, (i) => { ctx.mask[i] |= M.KEEP; });
  return ctx;
}

/** Grid cell index of the nearest cell to (x, y), or -1 off the grid. */
export function cellIndex(ctx, x, y) {
  const g = ctx.grid, c = Math.round((x - g.x0) / g.cell), r = Math.round((y - g.y0) / g.cell);
  return c < 0 || r < 0 || c >= g.cols || r >= g.rows ? -1 : r * g.cols + c;
}

/** Mask bits at (x, y) (all bits set off the grid). */
export function maskAt(ctx, x, y) {
  const i = cellIndex(ctx, x, y);
  return i < 0 ? 255 : ctx.mask[i];
}

/** Distance outside the arena rectangle (0 inside). */
export function outside(ctx, x, y) {
  const dx = x < 0 ? -x : x > ctx.w ? x - ctx.w : 0, dy = y < 0 ? -y : y > ctx.h ? y - ctx.h : 0;
  return dx === 0 ? dy : dy === 0 ? dx : Math.sqrt(dx * dx + dy * dy);
}

/** How much of what would hide the capital stays at (x, y) outside the arena: `least` in the middle of the view to it, 1 elsewhere. */
export const viewShare = ({ mission, w, h }, x, y, least) => gapAt(mission.capital, Math.atan2(y - h / 2, x - w / 2), least);

/** True when (x, y) is inside the arena shrunk by m. */
export const inArena = (ctx, x, y, m = 0) => x > m && y > m && x < ctx.w - m && y < ctx.h - m;
