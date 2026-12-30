// World generation entry: buildMapSteps(source, rng, arena, mission) -> map (docs/ARCHITECTURE.md "Map") as a step generator
// (core/tasks.js), buildMap for the same in one go, plus the skirmish recipe builder. Pipeline: plan sites, roads, rivers, bases, lakes and
// the country between them -> heights (relief, mountains, passes, water carve, pads,
// road profiles, bridges, slope clamp) -> surfaces -> special pieces, settlements, set pieces, fields, nature, furniture ->
// building pads and bases -> caches, zones, the settlements' guns, the building of the night dug in -> terrain finalizeMapSteps -> caches settled on the nav grid.
import {
  NIGHT_PLACES, NIGHT_RECIPES, BIOME_DEFS, WEATHER_DEFS, SKIRMISH_SIZES, SKIRMISH_BASES, SKIRMISH_SETPIECES, SKIRMISH_SITE_R, SKIRMISH_SITE_OFFSET, PLAN,
  FIELDS, WORLDGEN,
} from '../../config/worldgen.js';
import { BIOMES, SETTLEMENTS } from '../../config/catalog.js';
import { SLICE } from '../../config/game.js';
import { runNow } from '../../core/tasks.js';
import { finalizeMapSteps } from '../terrain.js';
import { createContext, M, perArea } from './context.js';
import { planSites, planRoads, RADIUS, GRID_TYPES } from './plan.js';
import { planRivers, planLakes, planCarve, applyCarve, waterRecords } from './water.js';
import { planRelief, baseHeights, flattenSites, clampSlopes, flattenPads, setBases } from './heightfield.js';
import { routeRoads, smoothRoads, buildBridges, paintRoads, roadFurniture, roadRecords } from './roads.js';
import { paintBase } from './surface.js';
import { creepOf, growthGrid } from './growth.js';
import { abandon } from './abandoned.js';
import { overgrow, paintPit } from './pit.js';
import { closeWalls, lockWalls, paintValley, planValley } from './valley.js';
import { layRamps, paintRamps, raiseHills } from './damvalley.js';
import { layLair } from './lair.js';
import { round1, stampShape } from './grid.js';
import { levelArrival } from './arrival.js';
import { batter, planRampart, raiseTerraces } from './rampart.js';
import { placeSpecials, placeSetpieces } from './setpieces.js';
import { fillFields } from './fields.js';
import { growNature } from './nature.js';
import { planBases, dressBases } from './bases.js';
import { planCountry } from './country.js';
import { hideCaches, settleCaches } from './caches.js';
import { placeEmplacements } from './emplacements.js';
import { planPowerplant } from './powerplant.js';
import { planStation } from './station.js';
import { placePositions } from './positions.js';
import { placeStrongpoint } from './strongpoint.js';
import { buildZones, regionName } from './names.js';
import { objDist } from '../../core/geom.js';
import { occNear } from './occupancy.js';
import * as village from './settlements/village.js';
import * as farmstead from './settlements/farmstead.js';
import * as town from './settlements/town.js';
import * as city from './settlements/city.js';
import * as industrial from './settlements/industrial.js';
import * as outpost from './settlements/outpost.js';
import * as mining from './settlements/mining.js';
import * as ruins from './settlements/ruins.js';

const SETTLE = { village, farmstead, town, city, industrial, outpost, mining, ruins };

/** Weather record from the recipe (kind/intensity may be given; open: no clouds, whatever falls) or the biome's choices. */
function makeWeather(ctx) {
  const rng = ctx.rng, w = ctx.recipe.weather || {}, kind = w.kind ?? rng.pick(ctx.biome.weather), D = WEATHER_DEFS[kind];
  const a = rng.next() * Math.PI * 2, speed = rng.range(...D.wind);
  return {
    kind, intensity: w.intensity ?? Math.round(rng.range(...D.intensity) * 100) / 100,
    wind: [round1(Math.cos(a) * speed), round1(Math.sin(a) * speed)], open: !!w.open,
  };
}

/** Keep forests and fields out of grid settlements (and the metro band). */
function markSites(ctx) {
  for (const s of ctx.sites) {
    if (!GRID_TYPES.includes(s.type) && s.type !== 'mining') continue;
    const r = s.metro ? Math.hypot(ctx.w, ctx.h) : s.r;
    stampShape(ctx.grid, s.x, s.y, 0, 0, 0, s.metro ? 0 : r, 0, (i) => { ctx.mask[i] |= M.SITE; });
    if (s.metro) stampShape(ctx.grid, ctx.w / 2, ctx.h / 2, 0, ctx.w / 2 + s.band, ctx.h / 2 + s.band, 0, 0, (i) => { ctx.mask[i] |= M.SITE; });
  }
}

const roundTurn = (rot) => Math.round(rot * 1000) / 1000;
const OBSTACLE_KEEP = ['id', 'kind', 'shape', 'x', 'y', 'r', 'hw', 'hh', 'rot', 'height', 'blocksShots', 'style', 'floors', 'base', 'camp', 'block', 'swept', 'piled', 'damage', 'brim', 'crest', 'posts', 'vital', 'fuel', 'side'];

/** Clean obstacle record (rounded, internal fields dropped). */
function obstacleRecord(o, id) {
  const out = {};
  for (const k of OBSTACLE_KEEP) if (o[k] !== undefined) out[k] = typeof o[k] !== 'number' ? o[k] : k === 'rot' ? roundTurn(o.rot) : round1(o[k]);
  out.id = id;
  return out;
}

/** Decor that does not sit inside an obstacle (unless meant to) and stays on the grid. */
function* keptDecor(ctx) {
  const g = ctx.grid, x1 = g.x0 + (g.cols - 1) * g.cell, y1 = g.y0 + (g.rows - 1) * g.cell, out = [];
  const buried = (d) => occNear(ctx.occ, { shape: 'circle', x: d.x, y: d.y, r: WORLDGEN.decorClear }, 0, (p) => objDist(p, d.x, d.y) < -WORLDGEN.decorClear);
  for (const [n, { keep, ...d }] of ctx.decor.entries()) {
    if (n % SLICE.obstacles === 0) yield;
    if (d.x < g.x0 || d.y < g.y0 || d.x > x1 || d.y > y1 || !(keep || d.kind === 'cable' || !buried(d))) continue;
    out.push({ ...d, x: round1(d.x), y: round1(d.y), rot: roundTurn(d.rot), scale: Math.round(d.scale * 100) / 100 });
  }
  return out;
}

/** Assemble the map from the context. */
function* assemble(ctx) {
  const ids = new Map(), obstacles = [];
  for (const [n, o] of ctx.obstacles.entries()) {
    if (n % (SLICE.obstacles * 8) === 0) yield;
    ids.set(o, n);
    obstacles.push(obstacleRecord(o, n));
  }
  const decor = yield* keptDecor(ctx);
  const name = ctx.recipe.name || regionName(ctx);
  return {
    map: {
      seed: ctx.seed, biome: ctx.biomeId, place: ctx.recipe.place, name, arena: { w: ctx.w, h: ctx.h }, weather: ctx.weather, time: ctx.time, moon: ctx.recipe.moon ?? null, capital: ctx.mission.capital ?? null,
      growth: ctx.growth, height: { ...ctx.grid, data: ctx.height }, surface: { ...ctx.grid, data: ctx.surface },
      water: waterRecords(ctx), top: ctx.rivers.length + ctx.lakes.length ? { ...ctx.grid, data: ctx.top } : null, outflow: ctx.recipe.special?.valley?.outflow ?? null, reservoir: ctx.recipe.special?.valley?.lake ?? null, roads: roadRecords(ctx),
      bridges: ctx.bridges.map((b) => ({
        x: round1(b.x), y: round1(b.y), rot: roundTurn(b.rot), len: round1(b.len), half: round1(b.half), top: round1(b.top),
      })),
      passes: ctx.passes.map((p) => ({ x: round1(p.x), y: round1(p.y), dx: p.dx, dy: p.dy, road: !!p.road })), // where the mountains around it open, and which way
      zones: ctx.zones, obstacles, decor, rubble: ctx.rubble, caches: ctx.caches, plateau: ctx.plateau, crown: ctx.crown ?? null, breaches: ctx.breaches ?? null, pall: ctx.recipe.special?.pall ?? null, creep: creepOf(ctx), signal: ctx.signal ?? null, steep: !!ctx.valley, decks: ctx.decks ?? null,
      emplacements: ctx.emplacements.map((e) => ({ ...e, x: round1(e.x), y: round1(e.y) })), strongpoint: ctx.strongpoint, anchors: ctx.anchors, rev: 0,
    },
    fixedIds: new Set([...ctx.fixed].map((o) => ids.get(o))),
  };
}

/** Settlements in building order: grid types claim their ground first. */
const gridFirst = (sites) => sites.slice().sort((a, b) => GRID_TYPES.includes(b.type) - GRID_TYPES.includes(a.type));

/** Lay out (`plan`) or build every settlement of a list; settlement modules may be step generators. */
function* settlements(ctx, sites, phase) {
  for (const s of sites) {
    yield* SETTLE[s.type][phase](s, ctx) ?? [];
    yield;
  }
}

/** Patchwork fields where the biome farms. */
function openFields(ctx) {
  if (ctx.biomeId === 'farmland') return fillFields(ctx, Math.round((ctx.w * ctx.h) / FIELDS.perArea));
  if (ctx.biomeId === 'township') return fillFields(ctx, perArea(ctx, FIELDS.townFields));
  return [];
}

/** The pipeline in order. Steps are plain functions of the context or step generators. */
const PIPELINE = [
  planRampart, planSites, planStation, planPowerplant, planRoads, planValley, planRivers, planBases, planLakes, planCountry, (ctx) => settlements(ctx, ctx.sites, 'plan'), markSites,
  planRelief, baseHeights, raiseHills, lockWalls, planCarve, applyCarve, routeRoads, flattenSites, levelArrival, smoothRoads, applyCarve, layRamps, buildBridges, clampSlopes, layLair,
  paintBase, paintPit, paintValley, paintRamps, paintRoads, placeSpecials, (ctx) => settlements(ctx, gridFirst(ctx.sites), 'build'), placeSetpieces, openFields,
  growNature, abandon, overgrow, closeWalls, roadFurniture, dressBases, batter, flattenPads, clampSlopes, raiseTerraces, setBases, hideCaches,
  function* (ctx) { ctx.growth = yield* growthGrid(ctx); }, function* (ctx) { ctx.zones = yield* buildZones(ctx); }, placeEmplacements, placeStrongpoint, placePositions,
];

/**
 * Step generator that builds a map (yields progress 0..1). `source` is the id of a night in NIGHT_RECIPES or a recipe object
 * (skirmishRecipe). Deterministic per rng.
 * @param {number|object} source  @param rng core/rng  @param arena {w, h}  @param mission MISSIONS row (defendTarget)
 */
export function* buildMapSteps(source, rng, arena, mission = {}) {
  const recipe = typeof source === 'object' ? source : NIGHT_PLACES[source]?.[mission.defendTarget] ?? NIGHT_RECIPES[source];
  if (!recipe) throw new Error(`no worldgen recipe for ${source}`);
  const ctx = createContext(recipe, rng, arena, mission);
  ctx.weather = makeWeather(ctx);
  ctx.time = recipe.time ?? rng.pick(ctx.biome.time);
  for (const [n, step] of PIPELINE.entries()) {
    yield n / (PIPELINE.length + 1);
    yield* step(ctx) ?? [];
  }
  yield PIPELINE.length / (PIPELINE.length + 1);
  const { map, fixedIds } = yield* assemble(ctx);
  const placed = map.obstacles.length;
  yield* finalizeMapSteps(map, fixedIds);
  yield;
  const moved = settleCaches(map);
  if (ctx.why) {
    Object.defineProperty(map, 'debug', {
      value: {
        why: ctx.why, removed: placed - map.obstacles.length, cachesMoved: moved,
        fields: ctx.fields.map((f) => [Math.round(f.x), Math.round(f.y), Math.round(f.hw), Math.round(f.hh), f.style]),
      },
    });
  }
  return map;
}

/** buildMapSteps in one go (tests, dev harnesses). */
export const buildMap = (source, rng, arena, mission) => runNow(buildMapSteps(source, rng, arena, mission));

// ---------- skirmish ----------

/** Square arena [w, h] for a skirmish size ('small' | 'medium' | 'large'). */
export function skirmishArena(size = 'medium') {
  const s = SKIRMISH_SIZES[size] ?? SKIRMISH_SIZES.medium;
  return [s, s];
}

const pickOr = (rng, v, list) => (!v || v === 'random' ? rng.pick(list) : v);
const SIDES = ['w', 'e', 'n', 's'], OPPOSITE = { w: 'e', e: 'w', n: 's', s: 'n' };

/**
 * Recipe for a free-play map from menu options {biome, settlement, size, weather, time} ('random' allowed): the main
 * settlement around the start, a through road with exits, a few set pieces (planCountry settles the rest).
 */
export function skirmishRecipe(options = {}, rng) {
  const biome = pickOr(rng, options.biome, BIOMES), B = BIOME_DEFS[biome];
  const type = pickOr(rng, options.settlement, biome === 'metro' ? ['city'] : [...B.settlements, B.settlements[0]].filter((t) => SETTLEMENTS.includes(t)));
  const size = SKIRMISH_SIZES[options.size] ?? SKIRMISH_SIZES.medium;
  const weather = pickOr(rng, options.weather, B.weather), time = pickOr(rng, options.time, B.time);
  const mainR = Math.round((SKIRMISH_SITE_R[type] ?? 0.2) * size), r = type === 'city' ? mainR : Math.min(mainR, RADIUS[type][1] * 1.2);
  const [px, py] = PLAN.endless.player, a0 = rng.next() * Math.PI * 2, off = (SKIRMISH_SITE_OFFSET[type] ?? 0) * r / size;
  const sites = [{ type, at: [px + Math.cos(a0) * off, py - 0.05 + Math.sin(a0) * off], r, main: true }];
  const a = rng.pick(SIDES), b = rng.chance(0.7) ? OPPOSITE[a] : rng.pick(SIDES.filter((s) => s !== a));
  const kind = ['metro', 'township', 'industrial'].includes(biome) ? 'highway' : 'dirt';
  const roads = biome === 'metro' ? [] : [{ kind, exit: a, via: [sites[0].at], to: b }];
  if (biome === 'industrial' || (type === 'industrial' && rng.chance(0.6))) {
    roads.push({ kind: 'rail', exit: 'w', via: [[0.3, rng.pick([0.12, 0.88])]], to: 'e' });
  }
  const pool = SKIRMISH_SETPIECES[biome].slice(), setpieces = [];
  for (let k = 0, n = rng.int(2, 3); k < n && pool.length; k++) setpieces.push({ kind: pool.splice(rng.int(0, pool.length - 1), 1)[0] });
  return {
    biome, weather: { kind: weather }, time, sites, roads, setpieces, skirmish: true, bases: SKIRMISH_BASES[options.size] ?? SKIRMISH_BASES.medium,
    anchors: { player: PLAN.endless.player, allies: PLAN.endless.allies },
    special: biome === 'badlands' ? { mesas: rng.int(2, 4) } : {},
  };
}
