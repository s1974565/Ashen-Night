import type { createInstances } from './instances.ts';
import type { bridgeDecks } from './bridge.ts';
import type { RenderContext, HeightAt } from '../types.ts';
import type { Point } from '../../core/math.ts';
import type { Rng } from '../../core/rng.ts';
import type { GameMap, Obstacle } from '../../sim/terrain.ts';
import type { Builder } from './builder.ts';
import type { LightCandidate, Emitter } from './lights.ts';
import type { Slots } from './slots.ts';
import type { Third } from './wallscars.ts';
// Puts every obstacle, decor item and supply cache of a map into the builder (merged models) or the instance templates.
// `site` = { ctx, b (builder), inst (instances.ts), slots, map, decks (bridge.ts), chunkOf(x, y) }.
import { PROPS, usualStyles } from '../../config/index.ts';
import { createRng } from '../../core/rng.ts';
import { hash2 } from '../../core/noise.ts';
import { onDeck } from './bridge.ts';
import { HOMES } from './homes.ts';
import { CITY } from './city.ts';
import { RURAL, RURAL_DECOR } from './rural.ts';
import { INDUSTRY } from './industry.ts';
import { MILITARY } from './military.ts';
import { dam } from './dam.ts';
import { doorlight, floodgate } from './doors.ts';
import { MINE_DECOR, excavator } from './mine.ts';
import { OUTSKIRTS, OUTSKIRTS_DECOR } from './outskirts.ts';
import { NEWFIELD_DECOR } from './newfield.ts';
import { QUARTERS_DECOR } from './quarters.ts';
import { VEHICLES } from './vehicles.ts';
import { NATURE, NATURE_DECOR } from './nature.ts';
import { HIVE, HIVE_DECOR } from './hive.ts';
import { scarSlots, scarsOf } from './wallscars.ts';
import { pillar } from './pillar.ts';
import { STREET, cacheModel, linkCables } from './street.ts';

export type DecorItem = GameMap['decor'][number];
interface Dimensions { W: number; D: number; H: number }
export interface Placement { style?: string; biome: string; rnd: Rng }
export interface ObstacleShape extends Placement, Dimensions {
  o: Obstacle; floors?: number; thirds?: Third[]; damage?: number; decor?: false;
}
export interface DecorShape extends Placement { o: DecorItem; s: number; len?: number; decor: true; lampColor?: number | null }
export interface PropRecord {
  o: Obstacle; style?: string; slot: number; thirds?: Third[]; base: number; H: number; R: number;
  cx: number; cz: number; down: boolean; dmg: number; watched?: boolean; em?: Emitter; fireLight?: LightCandidate;
}
export interface PropSite {
  ctx: RenderContext; b: Builder; inst: ReturnType<typeof createInstances>;
  slots: Slots; map: GameMap; decks: ReturnType<typeof bridgeDecks>; chunkOf: (posX: number, posY: number) => string;
}
export interface InstanceModel<Shape> {
  name: string; lod: string; cast?: boolean; spin?: boolean;
  model: (builder: Builder, variant: string) => void;
  low?: (builder: Builder, variant: string) => void;
  ref?: (variant: string) => Dimensions;
  tint?: (shape: Shape) => number | undefined;
  variant?: (shape: Shape) => string;
  extras?: (builder: Builder, shape: Shape, scaleX: number, scaleY: number) => void;
}
type PropDefinition<Shape> = InstanceModel<Shape> | ((builder: Builder, shape: Shape) => void);
interface Spot extends Point { base: number; yaw: number; slot: number; seed: number; cast: boolean }

const props = PROPS, sceneSlots = PROPS.slots;
const KINDS: Record<string, PropDefinition<ObstacleShape>> = {
  ...HOMES, ...CITY, ...RURAL, ...INDUSTRY, ...MILITARY, ...VEHICLES, ...NATURE, ...HIVE, ...OUTSKIRTS, pillar,
  excavator, floodgate, dam, crag: () => {}
}; // crag: the ground itself rises there
const DECOR: Record<string, PropDefinition<DecorShape>> = {
  ...STREET, ...NATURE_DECOR, ...RURAL_DECOR, ...HIVE_DECOR, ...MINE_DECOR, ...OUTSKIRTS_DECOR,
  ...QUARTERS_DECOR, ...NEWFIELD_DECOR, doorlight
};
const SWAY_DECOR = new Set(sceneSlots.swayDecor);
const stylesByBiome: Record<string, Record<string, string>> = props.biomeStyles;
const defaultHeight: Record<string, number> = props.defaultHeight;

/** Every obstacle there is or will be: those of the camps wait (map.stowed) until they are set up. */
export const standing = (map: GameMap) => [...map.obstacles ?? [], ...map.stowed ?? []];

/** Object slots the placed things of a map need. */
export function slotsNeeded(map: GameMap) {
  const obstacles = standing(map);
  const swaying = (map.decor || []).reduce((count, item) => count + (SWAY_DECOR.has(item.kind) ? 1 : 0), 0);
  return obstacles.length + scarSlots(obstacles) + (map.caches?.length ?? 0) + swaying;
}

/** Lowest ground under a footprint so nothing floats on a slope (foundations sink in). */
function footprintBase(heightAt: HeightAt, posX: number, posY: number, halfWidth: number, halfDepth: number, rot = 0) {
  const cosine = Math.cos(rot), sine = Math.sin(rot), corner = (along: number, across: number) => heightAt(
    posX + cosine * along * halfWidth - sine * across * halfDepth,
    posY + sine * along * halfWidth + cosine * across * halfDepth
  );
  return Math.min(heightAt(posX, posY), corner(-1, -1), corner(1, -1), corner(-1, 1), corner(1, 1));
}

/** Style for an obstacle: its own, the biome default, or a stable pick from the catalog. */
function styleOf(kind: string, style: string | undefined, biome: string, id: number) {
  if (style) return style;
  const byBiome = stylesByBiome[biome]?.[kind];
  if (byBiome) return byBiome;
  const list = usualStyles(kind);
  return list ? list[Math.floor(hash2(id ?? 0, 17) * list.length)] : undefined;
}

const seedOf = (point: Point) => Math.round(point.x) * 31 + Math.round(point.y) * 17;

/** Every obstacle and the power lines between them; returns the records destruction.ts works on. */
export function* buildObstacles(site: PropSite) {
  const { ctx, b: builder, slots, map, decks, chunkOf } = site;
  const records: PropRecord[] = [], list = standing(map);
  for (const obstacle of list) {
    const box = obstacle.shape === 'box';
    const halfWidth = box ? obstacle.hw : obstacle.r, halfDepth = box ? obstacle.hh : obstacle.r;
    const deck = onDeck(decks, obstacle.x, obstacle.y);
    const base = deck ? deck.top : obstacle.crest !== undefined ? obstacle.base : obstacle.base !== undefined ? Math.min(obstacle.base, ctx.heightAt(obstacle.x, obstacle.y)) : footprintBase(ctx.heightAt, obstacle.x, obstacle.y, halfWidth, halfDepth, obstacle.rot);
    // Extend a wall down to uneven ground without lowering the gun platforms on its crest.
    const foundation = obstacle.brim !== undefined || obstacle.style === 'barbette' ? obstacle.base - base : 0;
    const height = (obstacle.height ?? defaultHeight[obstacle.kind] ?? defaultHeight.other) + foundation;
    const slot = slots.alloc(obstacle.x, base, obstacle.y, height), seed = ((obstacle.id ?? 0) * 977 + seedOf(obstacle)) | 0;
    const shape: ObstacleShape = {
      W: halfWidth, D: halfDepth, H: height, style: styleOf(obstacle.kind, obstacle.style, map.biome, obstacle.id),
      floors: obstacle.floors, biome: map.biome, o: obstacle, damage: obstacle.damage,
      thirds: obstacle.scars && scarsOf(slots, obstacle, base, height), rnd: createRng(seed),
    };
    yield* place(site, KINDS[obstacle.kind] ?? genericBlock, shape, { x: obstacle.x, base, y: obstacle.y, yaw: -(obstacle.rot || 0), slot, seed, cast: true });
    if (shape.damage) slots.setDamage(slot, obstacle.damage ? obstacle.damage * props.damage.standing : shape.damage); // models may start pre-damaged (ruins)
    records.push({
      o: obstacle, style: shape.style, slot, thirds: shape.thirds, base, H: height,
      R: Math.max(halfWidth, halfDepth), cx: obstacle.x, cz: obstacle.y, down: false, dmg: shape.damage ?? 0
    });
    yield records.length / list.length;
  }
  yield* linkCables(builder, list, map.decor || [], ctx, chunkOf);
  return records;
}

export function* buildDecor(site: PropSite) {
  const { ctx, slots, map, decks } = site;
  const list = map.decor || [];
  for (let index = 0; index < list.length; index++) {
    const item = list[index], deck = onDeck(decks, item.x, item.y);
    const base = deck ? deck.top : ctx.heightAt(item.x, item.y);
    const scale = item.scale ?? 1, seed = seedOf(item) | 0;
    const slot = SWAY_DECOR.has(item.kind) ? slots.alloc(item.x, base, item.y, sceneSlots.swayHeight * scale) : 0;
    const decor: DecorShape = { s: scale, style: styleOf(item.kind, item.style, map.biome, seed), len: item.len, biome: map.biome, o: item, decor: true, rnd: createRng(seed) };
    yield* place(site, DECOR[item.kind] ?? DECOR.debris, decor, { x: item.x, base, y: item.y, yaw: -(item.rot || 0), slot, seed, cast: false });
    yield index / list.length;
  }
}

/** Supply caches: records {c, slot, gone} that sink away once taken. */
export function* buildCaches({ ctx, b: builder, slots, map, chunkOf }: PropSite) {
  const caches = [];
  for (const cache of map.caches || []) {
    const base = ctx.heightAt(cache.x, cache.y), slot = slots.alloc(cache.x, base, cache.y, props.cache.height);
    builder.begin(cache.x, base, cache.y, -hash2(cache.id ?? 0, 3) * 6.28, { chunk: chunkOf(cache.x, cache.y), pid: slot, cast: true, seed: (cache.id ?? 0) + 1 });
    cacheModel(builder, cache);
    caches.push({ c: cache, slot, gone: false });
    yield;
  }
  return caches;
}

/**
 * One obstacle or decor item (k: what its model is told) at spot { x, base, y, yaw, slot, seed, cast }. def: a model function
 * for the merged geometry, or an instanced kind { name, model, variant, low, lod, cast, ref, tint, spin, extras }.
 */
function* place<Shape extends ObstacleShape | DecorShape>(
  { b: builder, inst, chunkOf }: PropSite, def: PropDefinition<Shape>, shape: Shape,
  { x: posX, base, y: posY, yaw, slot, seed, cast }: Spot
) {
  const chunk = chunkOf(posX, posY);
  if (typeof def === 'function') {
    builder.begin(posX, base, posY, yaw, { chunk, pid: slot, seed, cast });
    def(builder, shape);
    return;
  }
  const variant = def.variant ? def.variant(shape) : shape.style ?? 'base';
  const key = `${def.name}:${variant}`;
  if (!inst.has(key)) {
    const { low } = def;
    yield* inst.buildTemplate(key, {
      lod: def.lod, cast: def.cast ?? cast,
      model: (template) => def.model(template, variant),
      low: low && ((template) => low(template, variant)),
    });
  }
  const ref = def.ref?.(variant) ?? { W: 1, D: 1, H: 1 };
  const [sx, sy, sz] = shape.decor ? [shape.s, shape.s, shape.s] : [shape.W / ref.W, shape.H / ref.H, shape.D / ref.D];
  const turn = def.spin ? hash2(seed, 5) * Math.PI * 2 : yaw;
  const radius = shape.decor ? props.instances.decorRadius * shape.s : Math.max(shape.W, shape.D, shape.H * 0.6);
  inst.add(key, posX, base, posY, turn, sx, sy, sz, slot, def.tint?.(shape), radius);
  if (def.extras) {
    builder.begin(posX, base, posY, turn, { chunk, pid: slot, seed, cast: false });
    def.extras(builder, shape, sx, sy);
  }
}

function genericBlock(builder: Builder, { W: halfWidth, D: halfDepth, H: height }: ObstacleShape) {
  builder.box('concreteDark', 0, -6, 0, halfWidth * 2, height + 6, halfDepth * 2);
}
