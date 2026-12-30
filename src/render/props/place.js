// Puts every obstacle, decor item and supply cache of a map into the builder (merged models) or the instance templates.
// `site` = { ctx, b (builder), inst (instances.js), slots, map, decks (bridge.js), chunkOf(x, y) }.
import { PROPS, usualStyles } from '../../config/index.js';
import { createRng } from '../../core/rng.js';
import { hash2 } from '../../core/noise.js';
import { onDeck } from './bridge.js';
import { HOMES } from './homes.js';
import { CITY } from './city.js';
import { RURAL, RURAL_DECOR } from './rural.js';
import { INDUSTRY } from './industry.js';
import { MILITARY } from './military.js';
import { dam } from './dam.js';
import { doorlight, floodgate } from './doors.js';
import { MINE_DECOR, excavator } from './mine.js';
import { OUTSKIRTS, OUTSKIRTS_DECOR } from './outskirts.js';
import { NEWFIELD_DECOR } from './newfield.js';
import { QUARTERS_DECOR } from './quarters.js';
import { VEHICLES } from './vehicles.js';
import { NATURE, NATURE_DECOR } from './nature.js';
import { HIVE, HIVE_DECOR } from './hive.js';
import { scarSlots, scarsOf } from './wallscars.js';
import { pillar } from './pillar.js';
import { STREET, cacheModel, linkCables } from './street.js';

const P = PROPS, S = PROPS.slots;
const KINDS = { ...HOMES, ...CITY, ...RURAL, ...INDUSTRY, ...MILITARY, ...VEHICLES, ...NATURE, ...HIVE, ...OUTSKIRTS, pillar, excavator, floodgate, dam, crag: () => {} }; // crag: the ground itself rises there
const DECOR = { ...STREET, ...NATURE_DECOR, ...RURAL_DECOR, ...HIVE_DECOR, ...MINE_DECOR, ...OUTSKIRTS_DECOR, ...QUARTERS_DECOR, ...NEWFIELD_DECOR, doorlight };
const SWAY_DECOR = new Set(S.swayDecor);

/** Every obstacle there is or will be: those of the camps wait (map.stowed) until they are set up. */
export const standing = (map) => [...map.obstacles ?? [], ...map.stowed ?? []];

/** Object slots the placed things of a map need. */
export function slotsNeeded(map) {
  const decor = map.decor || [];
  return standing(map).length + scarSlots(standing(map)) + (map.caches?.length ?? 0) + decor.reduce((n, d) => n + (SWAY_DECOR.has(d.kind) ? 1 : 0), 0);
}

/** Lowest ground under a footprint so nothing floats on a slope (foundations sink in). */
function footprintBase(heightAt, x, y, W, D, rot = 0) {
  const c = Math.cos(rot), s = Math.sin(rot), corner = (u, v) => heightAt(x + c * u * W - s * v * D, y + s * u * W + c * v * D);
  return Math.min(heightAt(x, y), corner(-1, -1), corner(1, -1), corner(-1, 1), corner(1, 1));
}

/** Style for an obstacle: its own, the biome default, or a stable pick from the catalog. */
function styleOf(kind, style, biome, id) {
  if (style) return style;
  const byBiome = P.biomeStyles[biome]?.[kind];
  if (byBiome) return byBiome;
  const list = usualStyles(kind);
  return list ? list[Math.floor(hash2(id ?? 0, 17) * list.length)] : undefined;
}

const seedOf = (o) => Math.round(o.x) * 31 + Math.round(o.y) * 17;

/** Every obstacle and the power lines between them; returns the records destruction.js works on. */
export function* buildObstacles(site) {
  const { ctx, b, slots, map, decks, chunkOf } = site;
  const records = [], list = standing(map);
  for (const o of list) {
    const box = o.shape === 'box';
    const W = box ? o.hw : o.r, D = box ? o.hh : o.r, H = o.height ?? P.defaultHeight[o.kind] ?? P.defaultHeight.other;
    const deck = onDeck(decks, o.x, o.y);
    const base = deck ? deck.top : o.crest !== undefined ? o.base : o.base !== undefined ? Math.min(o.base, ctx.heightAt(o.x, o.y)) : footprintBase(ctx.heightAt, o.x, o.y, W, D, o.rot);
    const slot = slots.alloc(o.x, base, o.y, H), seed = ((o.id ?? 0) * 977 + seedOf(o)) | 0;
    const k = { W, D, H, style: styleOf(o.kind, o.style, map.biome, o.id), floors: o.floors, biome: map.biome, o, damage: o.damage, thirds: o.scars && scarsOf(slots, o, base, H), rnd: createRng(seed) };
    yield* place(site, KINDS[o.kind] ?? genericBlock, k, { x: o.x, base, y: o.y, yaw: -(o.rot || 0), slot, seed, cast: true });
    if (k.damage) slots.setDamage(slot, o.damage ? o.damage * P.damage.standing : k.damage); // models may start pre-damaged (ruins)
    records.push({ o, style: k.style, slot, thirds: k.thirds, base, H, R: Math.max(W, D), cx: o.x, cz: o.y, down: false, dmg: k.damage ?? 0 });
    yield records.length / list.length;
  }
  yield* linkCables(b, list, map.decor || [], ctx, chunkOf);
  return records;
}

export function* buildDecor(site) {
  const { ctx, slots, map, decks } = site;
  const list = map.decor || [];
  for (let i = 0; i < list.length; i++) {
    const d = list[i], deck = onDeck(decks, d.x, d.y);
    const base = deck ? deck.top : ctx.heightAt(d.x, d.y);
    const s = d.scale ?? 1, seed = seedOf(d) | 0;
    const slot = SWAY_DECOR.has(d.kind) ? slots.alloc(d.x, base, d.y, S.swayHeight * s) : 0;
    const k = { s, style: styleOf(d.kind, d.style, map.biome, seed), len: d.len, biome: map.biome, o: d, decor: true, rnd: createRng(seed) };
    yield* place(site, DECOR[d.kind] ?? DECOR.debris, k, { x: d.x, base, y: d.y, yaw: -(d.rot || 0), slot, seed, cast: false });
    yield i / list.length;
  }
}

/** Supply caches: records {c, slot, gone} that sink away once taken. */
export function* buildCaches({ ctx, b, slots, map, chunkOf }) {
  const caches = [];
  for (const c of map.caches || []) {
    const base = ctx.heightAt(c.x, c.y), slot = slots.alloc(c.x, base, c.y, P.cache.height);
    b.begin(c.x, base, c.y, -hash2(c.id ?? 0, 3) * 6.28, { chunk: chunkOf(c.x, c.y), pid: slot, cast: true, seed: (c.id ?? 0) + 1 });
    cacheModel(b, c);
    caches.push({ c, slot, gone: false });
    yield;
  }
  return caches;
}

/**
 * One obstacle or decor item (k: what its model is told) at spot { x, base, y, yaw, slot, seed, cast }. def: a model function
 * for the merged geometry, or an instanced kind { name, model, variant, low, lod, cast, ref, tint, spin, extras }.
 */
function* place({ b, inst, chunkOf }, def, k, { x, base, y, yaw, slot, seed, cast }) {
  const chunk = chunkOf(x, y);
  if (typeof def === 'function') {
    b.begin(x, base, y, yaw, { chunk, pid: slot, seed, cast });
    def(b, k);
    return;
  }
  const v = def.variant ? def.variant(k) : k.style ?? 'base';
  const key = `${def.name}:${v}`;
  if (!inst.has(key)) {
    yield* inst.buildTemplate(key, { lod: def.lod, cast: def.cast ?? cast, model: (tb) => def.model(tb, v), low: def.low && ((tb) => def.low(tb, v)) });
  }
  const ref = def.ref?.(v) ?? { W: 1, D: 1, H: 1 };
  const [sx, sy, sz] = k.decor ? [k.s, k.s, k.s] : [k.W / ref.W, k.H / ref.H, k.D / ref.D];
  const turn = def.spin ? hash2(seed, 5) * Math.PI * 2 : yaw;
  const radius = k.decor ? P.instances.decorRadius * k.s : Math.max(k.W, k.D, k.H * 0.6);
  inst.add(key, x, base, y, turn, sx, sy, sz, slot, def.tint?.(k), radius);
  if (def.extras) {
    b.begin(x, base, y, turn, { chunk, pid: slot, seed, cast: false });
    def.extras(b, k, sx, sy);
  }
}

function genericBlock(b, { W, D, H }) {
  b.box('concreteDark', 0, -6, 0, W * 2, H + 6, D * 2);
}
