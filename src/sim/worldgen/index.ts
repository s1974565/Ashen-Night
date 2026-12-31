import type { Arena } from '../../core/math.ts';
import type { Rng } from '../../core/rng.ts';
import type { Pair } from '../types.ts';
import type { GameMap, GeneratedMap, Placed, Weather } from '../terrain.ts';
import type { Context, MapMission, MapRecipe, RoadSpec, Scenery, Settlement, SiteSpec, SkirmishOptions } from './types.ts';
// World generation entry: buildMapSteps(source, rng, arena, mission) -> map (docs/ARCHITECTURE.md "Map") as a step generator
// (core/tasks.ts), buildMap for the same in one go, plus the skirmish recipe builder. Pipeline: plan sites, roads, rivers, bases, lakes and
// the country between them -> heights (relief, mountains, passes, water carve, pads,
// road profiles, bridges, slope clamp) -> surfaces -> special pieces, settlements, set pieces, fields, nature, furniture ->
// building pads and bases -> caches, zones, the settlements' guns, the building of the night dug in -> terrain finalizeMapSteps -> caches settled on the nav grid.
import {
  NIGHT_PLACES, NIGHT_RECIPES, BIOME_DEFS, WEATHER_DEFS, SKIRMISH_SIZES, SKIRMISH_BASES, SKIRMISH_SETPIECES, SKIRMISH_SITE_R, SKIRMISH_SITE_OFFSET, PLAN,
  FIELDS, WORLDGEN,
} from '../../config/world/worldgen.ts';
import { BIOMES, SETTLEMENTS } from '../../config/world/catalog.ts';
import { SLICE } from '../../config/game.ts';
import { runNow } from '../../core/tasks.ts';
import { finalizeMapSteps } from '../terrain.ts';
import { createContext, MASK, perArea } from './context.ts';
import { planSites, planRoads, RADIUS, GRID_TYPES } from './plan.ts';
import { planRivers, planLakes, planCarve, applyCarve, waterRecords } from './water.ts';
import { planRelief, baseHeights, flattenSites, clampSlopes, flattenPads, setBases } from './heightfield.ts';
import { routeRoads, smoothRoads, buildBridges, paintRoads, roadFurniture, roadRecords } from './roads.ts';
import { paintBase } from './surface.ts';
import { creepOf, growthGrid } from './growth.ts';
import { abandon } from './abandoned.ts';
import { overgrow, paintPit } from './pit.ts';
import { closeWalls, lockWalls, paintValley, placeGalleries, planValley } from './valley.ts';
import { layRamps, paintRamps, raiseHills } from './damvalley.ts';
import { layLair } from './lair.ts';
import { round1, stampShape } from './grid.ts';
import { levelArrival } from './arrival.ts';
import { batter, planRampart, raiseTerraces } from './rampart.ts';
import { placeSpecials, placeSetpieces } from './setpieces.ts';
import { fillFields } from './fields.ts';
import { growNature } from './nature.ts';
import { planBases, dressBases } from './bases.ts';
import { planCountry } from './country.ts';
import { hideCaches, settleCaches } from './caches.ts';
import { placeEmplacements } from './emplacements.ts';
import { planPowerplant } from './powerplant.ts';
import { planStation } from './station.ts';
import { placePositions } from './positions.ts';
import { placeStrongpoint } from './hasty.ts';
import { buildZones, regionName } from './names.ts';
import { objDist } from '../../core/geom.ts';
import { occNear } from './occupancy.ts';
import * as village from './settlements/village.ts';
import * as farmstead from './settlements/farmstead.ts';
import * as town from './settlements/town.ts';
import * as city from './settlements/city.ts';
import * as industrial from './settlements/industrial.ts';
import * as outpost from './settlements/outpost.ts';
import * as mining from './settlements/mining.ts';
import * as ruins from './settlements/ruins.ts';

const SETTLE = { village, farmstead, town, city, industrial, outpost, mining, ruins };

/** Weather record from the recipe (kind/intensity may be given; open: no clouds, whatever falls) or the biome's choices. */
function makeWeather(context: Context): Weather {
  const rng = context.rng, weather = context.recipe.weather || {}, kind = weather.kind ?? rng.pick(context.biome.weather), definition = WEATHER_DEFS[kind];
  const angle = rng.next() * Math.PI * 2, speed = rng.range(...definition.wind);
  return {
    kind, intensity: weather.intensity ?? Math.round(rng.range(...definition.intensity) * 100) / 100,
    wind: [round1(Math.cos(angle) * speed), round1(Math.sin(angle) * speed)], open: !!weather.open,
  };
}

/** Keep forests and fields out of grid settlements (and the metro band). */
function markSites(context: Context) {
  for (const settlement of context.sites) {
    if (!GRID_TYPES.includes(settlement.type) && settlement.type !== 'mining') continue;
    const radius = settlement.metro ? Math.hypot(context.w, context.h) : settlement.r;
    stampShape(context.grid, settlement.x, settlement.y, 0, 0, 0, settlement.metro ? 0 : radius, 0, (index) => { context.mask[index] |= MASK.SITE; });
    if (settlement.metro) stampShape(
      context.grid, context.w / 2, context.h / 2, 0, context.w / 2 + settlement.band,
      context.h / 2 + settlement.band, 0, 0, (index) => { context.mask[index] |= MASK.SITE; }
    );
  }
}

const roundTurn = (rot: number) => Math.round(rot * 1000) / 1000;
const OBSTACLE_KEEP = [
  'id', 'kind', 'shape', 'x', 'y', 'r', 'hw', 'hh', 'rot', 'height', 'blocksShots', 'style', 'floors', 'base',
  'camp', 'block', 'swept', 'piled', 'damage', 'brim', 'crest', 'posts', 'vital', 'fuel', 'side'
] as const;

/** Clean obstacle record (rounded, internal fields dropped). */
function obstacleRecord(scenery: Scenery, id: number): Placed {
  const out: Partial<Record<keyof Placed, Placed[keyof Placed]>> = {};
  for (const key of OBSTACLE_KEEP) if (scenery[key] !== undefined) out[key] = typeof scenery[key] !== 'number' ? scenery[key] : key === 'rot' ? roundTurn(scenery.rot) : round1(scenery[key]);
  out.id = id;
  return out as Placed;
}

/** Decor that does not sit inside an obstacle (unless meant to) and stays on the grid. */
function* keptDecor(context: Context) {
  const layout = context.grid, x1 = layout.x0 + (layout.cols - 1) * layout.cell, y1 = layout.y0 + (layout.rows - 1) * layout.cell, out = [];
  const buried = (point: {x: number, y: number}) => occNear(
    context.occ, { shape: 'circle', x: point.x, y: point.y, r: WORLDGEN.decorClear }, 0,
    (scenery) => objDist(scenery, point.x, point.y) < -WORLDGEN.decorClear
  );
  for (const [count, { keep, ...definition }] of context.decor.entries()) {
    if (count % SLICE.obstacles === 0) yield;
    if (definition.x < layout.x0 || definition.y < layout.y0 || definition.x > x1 || definition.y > y1 || !(keep || definition.kind === 'cable' || !buried(definition))) continue;
    out.push({ ...definition, x: round1(definition.x), y: round1(definition.y), rot: roundTurn(definition.rot), scale: Math.round(definition.scale * 100) / 100 });
  }
  return out;
}

/** Assemble the map from the context. */
function* assemble(context: Context): Generator<void, { map: GeneratedMap, fixedIds: Set<number> }> {
  const { weather, time } = context;
  if (!weather || time === undefined) throw new Error('Missing map conditions');
  const ids = new Map<Scenery, number>(), obstacles = [];
  for (const [count, scenery] of context.obstacles.entries()) {
    if (count % (SLICE.obstacles * 8) === 0) yield;
    ids.set(scenery, count);
    obstacles.push(obstacleRecord(scenery, count));
  }
  const decor = yield* keptDecor(context);
  const name = context.recipe.name || regionName(context);
  const pall = context.recipe.special?.pall ?? null;
  return {
    map: {
      seed: context.seed, biome: context.biomeId, place: context.recipe.place, name, arena: { w: context.w, h: context.h },
      weather, time, moon: context.recipe.moon ?? null, capital: pall ? null : context.mission.capital ?? null,
      growth: context.growth, height: { ...context.grid, data: context.height }, surface: { ...context.grid, data: context.surface },
      water: waterRecords(context),
      top: context.rivers.length + context.lakes.length ? { ...context.grid, data: context.top } : null,
      outflow: context.recipe.special?.valley?.outflow ?? null, reservoir: context.recipe.special?.valley?.lake ?? null,
      roads: roadRecords(context),
      bridges: context.bridges.map((bridge) => ({
        x: round1(bridge.x), y: round1(bridge.y), rot: roundTurn(bridge.rot), len: round1(bridge.len), half: round1(bridge.half), top: round1(bridge.top),
      })),
      passes: context.passes.map((pass) => ({ x: round1(pass.x), y: round1(pass.y), dx: pass.dx, dy: pass.dy, road: !!pass.road })), // where the mountains around it open, and which way
      zones: context.zones, obstacles, decor, rubble: context.rubble, caches: context.caches, plateau: context.plateau,
      crown: context.crown ?? null, breaches: context.breaches ?? null, pall,
      creep: creepOf(context), signal: context.signal ?? null, steep: !!context.valley, decks: context.decks ?? null,
      emplacements: context.emplacements.map((aim) => ({ ...aim, x: round1(aim.x), y: round1(aim.y) })),
      strongpoint: context.strongpoint, anchors: context.anchors, rev: 0,
    },
    fixedIds: new Set([...context.fixed].map((scenery) => {
      const id = ids.get(scenery);
      if (id === undefined) throw new Error('Unplaced fixed obstacle');
      return id;
    })),
  };
}

/** Build the surrounding city last so the starting settlement can claim its own lots. */
const buildPriority = (site: Settlement) => site.inner ? -1 : Number(GRID_TYPES.includes(site.type));
const gridFirst = (sites: Settlement[]) => sites.slice().sort((left, right) => buildPriority(right) - buildPriority(left));

/** Lay out (`plan`) or build every settlement of a list; settlement modules may be step generators. */
function* settlements(context: Context, sites: Settlement[], phase: 'plan' | 'build') {
  for (const settlement of sites) {
    const generate = SETTLE[settlement.type as keyof typeof SETTLE][phase] as (site: Settlement, context: Context) => Iterable<void> | void;
    yield* generate(settlement, context) ?? [];
    yield;
  }
}

/** Patchwork fields where the biome farms. */
function openFields(context: Context) {
  if (context.biomeId === 'farmland') return fillFields(context, Math.round((context.w * context.h) / FIELDS.perArea));
  if (context.biomeId === 'township') return fillFields(context, perArea(context, FIELDS.townFields));
  return [];
}

/** The pipeline in order. Steps are plain functions of the context or step generators. */
const PIPELINE: ((context: Context) => Iterable<void> | void)[] = [
  planRampart, planSites, planStation, planPowerplant, planRoads, planValley, planRivers, planBases, planLakes, planCountry, (context) => settlements(context, context.sites, 'plan'), markSites,
  planRelief, baseHeights, raiseHills, lockWalls, planCarve, applyCarve, routeRoads, flattenSites, levelArrival, smoothRoads, applyCarve, layRamps, buildBridges, clampSlopes, layLair,
  paintBase, paintPit, paintValley, paintRamps, paintRoads, placeSpecials, (context) => settlements(context, gridFirst(context.sites), 'build'), placeSetpieces, openFields,
  growNature, abandon, overgrow, closeWalls, roadFurniture, dressBases, batter, flattenPads, clampSlopes, raiseTerraces, setBases, hideCaches,
  function* (context) { context.growth = yield* growthGrid(context); }, function* (context) { context.zones = yield* buildZones(context); }, placeEmplacements, placeStrongpoint, placePositions, placeGalleries,
];

/**
 * Step generator that builds a map (yields progress 0..1). `source` is the id of a night in NIGHT_RECIPES or a recipe object
 * (skirmishRecipe). Deterministic per rng.
 * @param {number|object} source  @param rng core/rng  @param arena {w, h}  @param mission MISSIONS row (defendTarget)
 */
export function* buildMapSteps(source: string | number | MapRecipe, rng: Rng, arena: Arena, mission: MapMission = {}) {
  const places: Record<string, Record<string, MapRecipe>> = NIGHT_PLACES;
  const { defendTarget } = mission;
  const recipe = typeof source === 'object' ? source
    : (defendTarget ? places[source]?.[defendTarget] : undefined) ?? NIGHT_RECIPES[source];
  if (!recipe) throw new Error(`no worldgen recipe for ${source}`);
  const context = createContext(recipe, rng, arena, mission);
  context.weather = makeWeather(context);
  context.time = recipe.time ?? rng.pick(context.biome.time);
  for (const [count, step] of PIPELINE.entries()) {
    yield count / (PIPELINE.length + 1);
    yield* step(context) ?? [];
  }
  yield PIPELINE.length / (PIPELINE.length + 1);
  const { map, fixedIds } = yield* assemble(context);
  const placed = map.obstacles.length;
  const finalized: GameMap = yield* finalizeMapSteps(map, fixedIds);
  yield;
  const moved = settleCaches(finalized);
  if (context.why) {
    Object.defineProperty(map, 'debug', {
      value: {
        why: context.why, removed: placed - map.obstacles.length, cachesMoved: moved,
        fields: context.fields.map((field) => [Math.round(field.x), Math.round(field.y), Math.round(field.hw), Math.round(field.hh), field.style]),
      },
    });
  }
  return finalized;
}

/** buildMapSteps in one go (tests, dev harnesses). */
export const buildMap = (source: string | number | MapRecipe, rng: Rng, arena: Arena, mission?: MapMission) => runNow(buildMapSteps(source, rng, arena, mission));

// ---------- skirmish ----------

/** Square arena [w, h] for a skirmish size ('small' | 'medium' | 'large'). */
export function skirmishArena(size = 'medium'): Pair {
  const sideLength = SKIRMISH_SIZES[size] ?? SKIRMISH_SIZES.medium;
  return [sideLength, sideLength];
}

/** Each choice consumes one roll, including overrides, so later choices stay on the same seed. */
function pickOr(rng: Rng, name: string | undefined, list: readonly string[]) {
  const rolled = rng.pick(list);
  return name && name !== 'random' ? name : rolled;
}
const SIDES = ['w', 'e', 'n', 's'] as const, OPPOSITE = { w: 'e', e: 'w', n: 's', s: 'n' };

/**
 * Recipe for a free-play map from menu options {biome, settlement, size, weather, time} ('random' allowed): the main
 * settlement around the start, a through road with exits, a few set pieces (planCountry settles the rest).
 */
export function skirmishRecipe(options: SkirmishOptions = {}, rng: Rng): MapRecipe {
  const biome = pickOr(rng, options.biome, BIOMES), biomeDef = BIOME_DEFS[biome];
  const type = pickOr(rng, options.settlement, biome === 'metro' ? ['city'] : [...biomeDef.settlements, biomeDef.settlements[0]].filter((type) => SETTLEMENTS.includes(type)));
  const size = SKIRMISH_SIZES[options.size ?? 'medium'] ?? SKIRMISH_SIZES.medium;
  const weather = pickOr(rng, options.weather, biomeDef.weather), time = pickOr(rng, options.time, biomeDef.time);
  const mainR = Math.round((SKIRMISH_SITE_R[type] ?? 0.2) * size);
  const radius = type === 'city' ? mainR : Math.min(mainR, RADIUS[type as keyof typeof RADIUS][1] * 1.2);
  const [px, py] = PLAN.endless.player, a0 = rng.next() * Math.PI * 2, off = (SKIRMISH_SITE_OFFSET[type] ?? 0) * radius / size;
  const start = [px + Math.cos(a0) * off, py - 0.05 + Math.sin(a0) * off];
  const sites: SiteSpec[] = [{ type, at: start, r: radius, main: true }];
  const first = rng.pick(SIDES);
  const second = rng.chance(0.7) ? OPPOSITE[first] : rng.pick(SIDES.filter((name) => name !== first));
  const kind = ['metro', 'township', 'industrial'].includes(biome) ? 'highway' : 'dirt';
  const roads: RoadSpec[] = [];
  if (biome !== 'metro') roads.push({ kind, exit: first, via: [start], to: second });
  else if (type !== 'city') {
    sites.push({ type: 'city', at: [0.5, 0.5], r: size * SKIRMISH_SITE_R.city, main: true, surrounds: 0 });
    roads.push({ kind: 'street', site: 0, link: true });
  }
  if (biome === 'industrial' || (type === 'industrial' && rng.chance(0.6))) {
    roads.push({ kind: 'rail', exit: 'w', via: [[0.3, rng.pick([0.12, 0.88])]], to: 'e' });
  }
  const pool = SKIRMISH_SETPIECES[biome].slice(), setpieces = [];
  for (let slot = 0, count = rng.int(2, 3); slot < count && pool.length; slot++) setpieces.push({ kind: pool.splice(rng.int(0, pool.length - 1), 1)[0] });
  return {
    biome, weather: { kind: weather }, time, sites, roads, setpieces, skirmish: true, bases: SKIRMISH_BASES[options.size ?? 'medium'] ?? SKIRMISH_BASES.medium,
    anchors: { player: PLAN.endless.player, allies: PLAN.endless.allies },
    special: biome === 'badlands' ? { mesas: rng.int(2, 4) } : {},
  };
}
export type { MapRecipe, SkirmishOptions } from './types.ts';
