import type { Arena } from '../../core/math.ts';
import type { Rng } from '../../core/rng.ts';
import type { Pair } from '../types.ts';
import type { Anchors } from '../terrain.ts';
import type { AnchorPlan, Context, MapMission, MapRecipe } from './types.ts';
// Generation context: grids (height, surface, water class, placement mask), anchors and their keep-outs, output lists.
import { chaikin } from '../../core/curve.ts';
import { gapAt } from '../../core/world/capital.ts';
import { WORLDGEN, BIOME_DEFS } from '../../config/world/worldgen.ts';
import { CONVOY } from '../../config/missions/convoy.ts';
import { MAP_RULES } from '../../config/world/maps.ts';
import { BASES } from '../../config/combat/swarm.ts';
import { NESTS } from '../../config/missions/nests.ts';
import { SURFACE_ID } from '../../config/world/catalog.ts';
import { alongPoly, polyLength, resample, stampSegment } from './grid.ts';
import { createOccupancy } from './occupancy.ts';

const ROAD_PIECE = 160; // the convoy's road is kept clear in pieces of this length

/** Placement mask bits (ctx.mask, one byte per grid cell). */
export const MASK = { WATER: 1, DEEP: 2, ROAD: 4, KEEP: 8, FIELD: 16, PAVED: 32, BANK: 64, SITE: 128 };
/** Water class per cell (ctx.wclass). */
export const WATER_CLASS = { NONE: 0, BANK: 1, SHALLOW: 2, DEEP: 3 };

/**
 * The convoy's road {pts: from border to border, blocks: for every heap on it {x, y, dx, dy (the way the road runs there), block (which of CONVOY.blocks)}}
 * from the way it is to take, [[x, y]..] in shares of the arena, always eastward.
 */
function convoyRoad(way: Pair[], width: number) {
  const pts = resample(chaikin(way, CONVOY.smooth), 40), cum = polyLength(pts);
  const reach = (positionX: number) => cum[Math.max(1, pts.findIndex((coordinates) => coordinates[0] >= positionX * width))];
  const blocks = CONVOY.blocks.flatMap(({ at, heaps }, block) => Array.from({ length: heaps }, (_, index) => {
    const { x: positionX, y: positionY, tx, ty } = alongPoly(pts, cum, reach(at) + index * CONVOY.apart);
    return { x: positionX, y: positionY, dx: tx, dy: ty, block };
  }));
  return { pts, blocks };
}

/** Absolute anchors from fractions of the arena. */
function placeAnchors(def: AnchorPlan, width: number, height: number): Anchors {
  const at = (point: readonly number[]): [number, number] => [point[0] * width, point[1] * height];
  const anchors: Anchors = {
    player: at(def.player), allies: (def.allies || []).map(at),
    bases: (def.bases || []).map(([positionX, positionY, size]) => [...at([positionX as number, positionY as number]).map(Math.round), size] as [number, number, string]),
  };
  if (def.structures) {
    anchors.structures = Object.fromEntries(Object.entries(def.structures).map(([key, coordinates]) => [key, at(coordinates)]));
    anchors.structure = Object.values(anchors.structures)[0];
  }
  if (def.rooms) anchors.rooms = def.rooms; // [[[x, y], radius], ...]
  if (def.nests) anchors.nests = def.nests.map((point) => [...at(point as readonly number[]), ...point.slice(2)] as [number, number, string?]); // [x, y, grade (NESTS)?]
  if (def.road) {
    anchors.road = convoyRoad(def.road.map(at), width);
    anchors.nests = anchors.road.blocks.map(({ x: positionX, y: positionY }) => [positionX, positionY]);
  }
  if (def.landing) anchors.landing = at(def.landing); // where the player comes down, when that is not where the place has been cleared for them
  if (def.again) anchors.again = at(def.again); // where whoever lost the night starts it once more
  if (def.bossSpawn) anchors.bossSpawn = at(def.bossSpawn);
  if (def.pickup) anchors.pickup = at(def.pickup); // where the carrier looks for a place in the end (sim/director/lift.ts), not around the player
  return anchors;
}

/** Radius of the ground that stays clear around each kind of anchor. */
export const ANCHOR_CLEAR = {
  player: MAP_RULES.startClear, allies: MAP_RULES.allyClear, structures: MAP_RULES.structureClear, nests: MAP_RULES.nestClear, bossSpawn: MAP_RULES.bossClear,
};

/** Circles [x, y, r] around the anchors of the kinds that `radii` names: {kind: r}, usually ANCHOR_CLEAR with a step's own margins. */
export function anchorCircles(anchors: Anchors, radii: Record<string, number>) {
  const points = { player: [anchors.player], allies: anchors.allies, structures: Object.values(anchors.structures ?? {}), nests: anchors.nests ?? [],
    bossSpawn: anchors.bossSpawn ? [anchors.bossSpawn] : [], bases: anchors.bases };
  return Object.entries(radii).flatMap(([kind, radius]) => points[kind as keyof typeof points].map(([positionX, positionY]) => [positionX, positionY, radius]));
}

/** Circles {x, y, r} of the ground that the swarm's bases cover. */
export const baseGround = ({ bases }: Anchors) => bases.map(([positionX, positionY, size]) => ({ x: positionX, y: positionY, r: BASES.sizes[size].r }));

/** Keep-out capsules {ax, ay, bx, by, r} around the anchors and recipe clear circles. */
function keepouts(recipe: MapRecipe, anchors: Anchors, width: number, height: number) {
  const clear = (recipe.clear || []).map((center) => [center.at[0] * width, center.at[1] * height, center.r]);
  const graded = (anchors.nests ?? []).flatMap(([positionX, positionY, grade]) => (grade ? [[positionX, positionY, NESTS[grade].clear]] : []));
  const key = [...anchorCircles(anchors, ANCHOR_CLEAR), ...clear, ...graded].map(([positionX, positionY, radius]) => ({ ax: positionX, ay: positionY, bx: positionX, by: positionY, r: radius }));
  if (anchors.road) {
    const [[x0, y0]] = anchors.road.pts, [x1, y1] = anchors.road.pts.at(-1)!, way = [[x0 - WORLDGEN.margin, y0], ...resample(anchors.road.pts, ROAD_PIECE), [x1 + WORLDGEN.margin, y1]];
    for (let index = 1; index < way.length; index++) key.push({ ax: way[index - 1][0], ay: way[index - 1][1], bx: way[index][0], by: way[index][1], r: MAP_RULES.roadClear });
  }
  return key;
}

/** Keep a circle, or everything within r of the way from (x, y) to (bx, by), clear of what the later steps place. */
export function keepClear(context: Context, positionX: number, positionY: number, radius: number, bx = positionX, by = positionY) {
  context.keepouts.push({ ax: positionX, ay: positionY, bx, by, r: radius });
  stampSegment(context.grid, positionX, positionY, bx, by, radius + context.grid.cell * 0.75, (index) => { context.mask[index] |= MASK.KEEP; });
}

/** How many of something an arena gets when the reference arena has n of it: by its ground (perArea) or by its border (perEdge). */
export const perArea = (context: Context, count: number) => Math.round((count * context.w * context.h) / WORLDGEN.refSide ** 2);
export const perEdge = (context: Context, count: number) => Math.round((count * (context.w + context.h)) / (2 * WORLDGEN.refSide));

/** Fresh generation state for a recipe. */
export function createContext(recipe: MapRecipe, rng: Rng, arena: Arena, mission: MapMission): Context {
  const { w: width, h: height } = arena, { cell, margin } = WORLDGEN, toCity = Math.sin(mission.capital?.az ?? 0) > 0.7 && !recipe.apart, onward = toCity || recipe.special?.valley?.lake ? WORLDGEN.onward : 0;
  const cols = Math.ceil((width + 2 * margin) / cell) + 1, rows = Math.ceil((height + 2 * margin + onward) / cell) + 1, count = cols * rows;
  const grid = { x0: -margin, y0: -margin, cell, cols, rows };
  const biome = BIOME_DEFS[recipe.biome];
  const anchors = placeAnchors(recipe.anchors, width, height);
  const { at, ...land } = recipe.special?.plateau ?? {};
  const heights = new Float32Array(count);
  const context: Context = {
    plateau: at ? { x: at[0] * width, y: at[1] * height, ...land } as Context['plateau'] : null,
    rng, recipe, mission, w: width, h: height, grid, anchors, onward, // onward: how much farther the land goes on to the south, where the capital lies and something leads there, or where a lake does
    seed: rng.int(1, 1e9), biomeId: recipe.biome, biome,
    relief: { ...biome.relief, ...recipe.relief },
    height: heights, surface: new Uint8Array(count).fill(SURFACE_ID[biome.surface.base]), mask: new Uint8Array(count),
    wclass: new Uint8Array(count), lock: new Uint8Array(count), // lock: cells the slope clamp leaves alone (bridge decks)
    hgrid: { ...grid, data: heights }, wcone: new Float32Array(count).fill(Infinity), top: new Float32Array(count).fill(-Infinity), // wcone: water carve ceiling (river and lake beds and banks); top: height of the water that stands there
    keepouts: keepouts(recipe, anchors, width, height),
    sites: [], pads: [], legs: [], rivers: [], lakes: [], passes: [], exits: [], roads: [], bridges: [], zones: [], fields: [],
    why: recipe.debug ? {} : null, // placement failure tally for dev harnesses
    obstacles: [], decor: [], rubble: [], caches: [], emplacements: [], strongpoint: [], fixed: new Set(), occ: createOccupancy(), groupSeq: 1, forests: [], hills: [],
    mounds: [], heaps: [], craters: [],
    fort: null, // {x, y, r}: the ground of a fortress the convoy drives to (arrival.ts)
  };
  for (const key of context.keepouts) stampSegment(grid, key.ax, key.ay, key.bx, key.by, key.r + cell * 0.75, (index) => { context.mask[index] |= MASK.KEEP; });
  return context;
}

/** Grid cell index of the nearest cell to (x, y), or -1 off the grid. */
export function cellIndex(context: Context, positionX: number, positionY: number) {
  const layout = context.grid, column = Math.round((positionX - layout.x0) / layout.cell), row = Math.round((positionY - layout.y0) / layout.cell);
  return column < 0 || row < 0 || column >= layout.cols || row >= layout.rows ? -1 : row * layout.cols + column;
}

/** Mask bits at (x, y) (all bits set off the grid). */
export function maskAt(context: Context, positionX: number, positionY: number) {
  const index = cellIndex(context, positionX, positionY);
  return index < 0 ? 255 : context.mask[index];
}

/** Distance outside the arena rectangle (0 inside). */
export function outside(context: Context, positionX: number, positionY: number) {
  const dx = positionX < 0 ? -positionX : positionX > context.w ? positionX - context.w : 0, dy = positionY < 0 ? -positionY : positionY > context.h ? positionY - context.h : 0;
  return dx === 0 ? dy : dy === 0 ? dx : Math.sqrt(dx * dx + dy * dy);
}

/** How much of what would hide the capital stays at (x, y) outside the arena: `least` in the middle of the view to it, 1 elsewhere. */
export const viewShare = (
  { mission, w: width, h: height }: Context, positionX: number, positionY: number, least: number
) => gapAt(mission.capital, Math.atan2(positionY - height / 2, positionX - width / 2), least);

/** True when (x, y) is inside the arena shrunk by m. */
export const inArena = (context: Context, positionX: number, positionY: number, middle = 0) => positionX > middle && positionY > middle && positionX < context.w - middle && positionY < context.h - middle;
