import type { GameMap } from '../terrain.ts';
import type { Context } from './types.ts';
// Nature: forests from a warped density field with clearings (passable trunks inside the arena, dense framing forest on
// the slopes outside), rock outcrops and boulders, bushes at forest edges, grass and flowers, reeds along the water,
// stumps, logs and puddles.
import { CAPITAL } from '../../config/world/capital.ts';
import { DECOR_SCALE, NATURE, WATER } from '../../config/world/worldgen.ts';
import { SURFACE_ID } from '../../config/world/catalog.ts';
import { TAU } from '../../core/math.ts';
import { createRng } from '../../core/rng.ts';
import { offPlateau } from '../../core/world/plateau.ts';
import { warped, fbm } from '../../core/noise.ts';
import { MASK, WATER_CLASS, cellIndex, outside, inArena, perArea, perEdge, viewShare } from './context.ts';
import { hAt } from './heightfield.ts';
import { bareRock } from './growth.ts';
import { growHive } from './hive.ts';
import { relic } from './pit.ts';
import { wooded } from './valley.ts';
import { place, compound, commitCompound, addDecor, strew } from './place.ts';
import { polyLength, alongPoly } from './grid.ts';

/** Forest density 0..1 at (x, y) (fields avoid where it is high). */
export const forestDensity = (context: Context, positionX: number, positionY: number) => (isFelled(context.plateau, positionX, positionY) || (context.valley && !wooded(context, positionX, positionY)) ? 0 : warped(
  positionX / NATURE.densityScale, positionY / NATURE.densityScale, context.seed + 500, NATURE.densityWarp / NATURE.densityScale, 3
));

/** On the open slopes of a plateau, where the woods are felled? */
function isFelled(plateau: GameMap['plateau'], positionX: number, positionY: number) {
  if (!plateau) return false;
  const distance = offPlateau(plateau, positionX, positionY);
  return distance > plateau.felled[0] && distance < plateau.felled[1];
}

/** Near a settlement that keeps its own trees? */
const inSettlement = (context: Context, positionX: number, positionY: number) => context.sites.some((settlement) => Math.hypot(positionX - settlement.x, positionY - settlement.y) < settlement.r * 0.8 + NATURE.siteFade * 0.5);

/** Tree style for a spot: the biome list indexed by slow noise. */
function treeStyle(context: Context, positionX: number, positionY: number) {
  const list = context.biome.nature.trees;
  return list[Math.min(list.length - 1, Math.floor(fbm(positionX / 400, positionY / 400, context.seed + 9, 2) * list.length * 1.2))];
}

/** Forests inside the arena (gap rule) and outside on the slopes (dense). */
function* forests(context: Context) {
  const rng = context.rng, nature = context.biome.nature, layout = context.grid;
  const forbid = MASK.WATER | MASK.ROAD | MASK.KEEP | MASK.FIELD | MASK.PAVED | MASK.SITE;
  const accept = 0.55 + 0.45 * nature.forest;
  const rowStep = NATURE.treeStep * 0.866;
  for (let positionY = NATURE.treeStep / 2, row = 0; positionY < context.h; positionY += rowStep, row++) {
    for (let positionX = NATURE.treeStep / 2 + (row % 2) * NATURE.treeStep * 0.5; positionX < context.w; positionX += NATURE.treeStep) {
      const px = positionX + rng.range(-1, 1) * NATURE.treeJitter * NATURE.treeStep, py = positionY + rng.range(-1, 1) * NATURE.treeJitter * NATURE.treeStep;
      if (forestDensity(context, px, py) < nature.forestAt || !rng.chance(accept)) continue;
      if (fbm(px / NATURE.clearingScale, py / NATURE.clearingScale, context.seed + 77, 2) > NATURE.clearingAt || inSettlement(context, px, py)) continue;
      const scenery = place(context, 'tree', { x: px, y: py, style: treeStyle(context, px, py) }, { forbid });
      if (scenery) context.forests.push(scenery);
    }
    yield;
  }
  const reach = NATURE.outsideReach, step = NATURE.outsideStep;
  for (let positionY = -reach; positionY < context.h + reach; positionY += step) {
    for (let positionX = -reach; positionX < context.w + reach; positionX += step) {
      if (inArena(context, positionX, positionY, -step)) continue;
      const px = positionX + rng.range(-0.45, 0.45) * step, py = positionY + rng.range(-0.45, 0.45) * step, od = outside(context, px, py);
      if (od <= 0 || od > reach || px < layout.x0 + 60 || py < layout.y0 + 60) continue;
      if (forestDensity(context, px, py) < nature.forestAt - 0.08 || !rng.chance(nature.outside * viewShare(context, px, py, CAPITAL.gap.trees))) continue;
      const height = hAt(context, px, py);
      const slope = Math.abs(hAt(context, px + 20, py) - hAt(context, px - 20, py)) / 40 + Math.abs(hAt(context, px, py + 20) - hAt(context, px, py - 20)) / 40;
      if (height > NATURE.treeline || slope > NATURE.outsideMaxSlope || inSettlement(context, px, py)) continue;
      place(context, 'tree', { x: px, y: py, style: treeStyle(context, px, py) }, { forbid: MASK.WATER | MASK.ROAD | MASK.SITE | MASK.FIELD, outside: true });
    }
    yield;
  }
}

/** Rock outcrops (overlapping rocks in one group) inside, bigger scattered rocks outside, single boulders. */
function* rocks(context: Context) {
  const rng = context.rng, nature = context.biome.nature, forbid = MASK.WATER | MASK.ROAD | MASK.KEEP | MASK.FIELD | MASK.PAVED | MASK.SITE;
  const outcrops = perArea(context, nature.outcrops), boulders = perArea(context, nature.boulders);
  for (let slot = 0, tries = 0; slot < outcrops && tries < outcrops * 10; tries++) {
    const positionX = rng.range(100, context.w - 100), positionY = rng.range(100, context.h - 100);
    if (inSettlement(context, positionX, positionY)) continue;
    const otherCompound = compound(context);
    for (let offset = 0, count = rng.int(...NATURE.outcropRocks); offset < count; offset++) {
      const angle = rng.next() * TAU, distance = offset ? rng.range(0.5, 1) * NATURE.outcropSpread : 0, radius = rng.range(26, 60) * (offset ? 0.8 : 1);
      otherCompound.add(
        'rock',
        { x: positionX + Math.cos(angle) * distance, y: positionY + Math.sin(angle) * distance, r: radius, style: bareRock(context, positionX, positionY) ? 'red' : nature.rock, height: radius * rng.range(1.2, 1.9) }
      );
    }
    if (commitCompound(context, otherCompound, { forbid })) slot++;
    yield;
  }
  for (let slot = 0, tries = 0; slot < boulders && tries < boulders * 10; tries++) {
    const positionX = rng.range(80, context.w - 80), positionY = rng.range(80, context.h - 80);
    if (!inSettlement(context, positionX, positionY) && place(
      context, 'boulder',
      { x: positionX, y: positionY, r: rng.range(...NATURE.boulderR), style: bareRock(context, positionX, positionY) ? 'stone' : undefined },
      { forbid }
    )) slot++;
  }
  for (let slot = 0, count = perEdge(context, nature.outsideRocks); slot < count; slot++) {
    const side = rng.int(0, 3), progress = rng.next(), off = rng.range(80, 700);
    const positionX = side === 0 ? -off : side === 1 ? context.w + off : progress * context.w, positionY = side === 2 ? -off : side === 3 ? context.h + off : progress * context.h;
    const radius = rng.range(...NATURE.outsideRockR);
    if (viewShare(context, positionX, positionY, 0) < 1) continue;
    place(
      context, 'rock',
      { x: positionX, y: positionY, r: radius, style: bareRock(context, positionX, positionY) ? 'red' : nature.rock, height: radius * rng.range(1.2, 2.2) },
      { forbid: MASK.WATER | MASK.ROAD | MASK.SITE, outside: true }
    );
  }
}

/** Bushes along forest edges and here and there in the open. */
function* bushes(context: Context) {
  const rng = context.rng, nature = context.biome.nature, forbid = MASK.WATER | MASK.ROAD | MASK.KEEP | MASK.FIELD | MASK.PAVED | MASK.SITE;
  for (let positionY = NATURE.bushStep / 2; positionY < context.h; positionY += NATURE.bushStep) {
    for (let positionX = NATURE.bushStep / 2; positionX < context.w; positionX += NATURE.bushStep) {
      const px = positionX + rng.range(-0.4, 0.4) * NATURE.bushStep, py = positionY + rng.range(-0.4, 0.4) * NATURE.bushStep, distance = forestDensity(context, px, py);
      const edge = distance > nature.forestAt - 0.07 && distance < nature.forestAt + 0.02;
      if (!(edge ? rng.chance(nature.bushes) : rng.chance(nature.bushes * 0.08)) || inSettlement(context, px, py)) continue;
      place(context, 'bush', { x: px, y: py, style: nature.bush }, { forbid });
    }
    yield;
  }
}

const GRASSY = new Set([SURFACE_ID.grass, SURFACE_ID.field, SURFACE_ID.dirt, SURFACE_ID.ash, SURFACE_ID.sand, SURFACE_ID.snow, SURFACE_ID.mud]);

/** Grass tufts, flowers, stumps and logs, puddles in wet weather. */
function* groundCover(context: Context) {
  const rng = context.rng, nature = context.biome.nature, wet = ['rain', 'storm'].includes(context.weather!.kind);
  const puddles = wet && context.recipe.skirmish ? createRng(context.seed) : rng;
  for (let positionY = -200; positionY < context.h + 200; positionY += NATURE.grassStep) {
    for (let positionX = -200; positionX < context.w + 200; positionX += NATURE.grassStep) {
      const px = positionX + rng.range(-0.5, 0.5) * NATURE.grassStep, py = positionY + rng.range(-0.5, 0.5) * NATURE.grassStep, slot = cellIndex(context, px, py);
      if (slot < 0 || context.mask[slot] & (MASK.ROAD | MASK.PAVED) || context.wclass[slot] >= WATER_CLASS.SHALLOW) continue;
      const surfaceId = context.surface[slot], count = fbm(px / 260, py / 260, context.seed + 41, 2), distance = forestDensity(context, px, py);
      if (wet && (surfaceId === SURFACE_ID.mud || surfaceId === SURFACE_ID.dirt) && puddles.chance(NATURE.puddleChance)) {
        addDecor(context, 'puddle', px, py, puddles.next() * TAU, { scale: puddles.range(...DECOR_SCALE.puddle) });
      }
      if (distance > nature.forestAt && rng.chance(NATURE.stumpChance * 0.4)) addDecor(context, rng.chance(0.5) ? 'stump' : 'log', px, py, rng.next() * TAU);
      if (!GRASSY.has(surfaceId) || count < NATURE.grassAt || !rng.chance(Math.min(1, nature.grass * 0.7))) continue;
      const flower = surfaceId === SURFACE_ID.grass && count > NATURE.flowersAt && rng.chance(0.5);
      addDecor(context, flower ? 'flowers' : 'grass', px, py, rng.next() * TAU);
    }
    yield;
  }
}

/** Reeds along shallow river and lake edges (not on ice). */
function reeds(context: Context) {
  if (context.biome.water.frozen) return;
  const rng = context.rng;
  const edgeWalk = (pts: readonly (readonly number[])[], offset: number) => {
    const cum = polyLength(pts), total = cum[cum.length - 1];
    for (let step = 0; step < total; step += NATURE.reedsStep) {
      const point = alongPoly(pts, cum, step);
      if (!inArena(context, point.x, point.y, -300) || fbm(point.x / 200, point.y / 200, context.seed + 61, 2) < 0.45) continue;
      for (const side of offset ? [-1, 1] : [1]) {
        const distance = (offset || 0) + rng.range(-NATURE.reedsBand, NATURE.reedsBand * 0.6), positionX = point.x - point.ty * side * distance, positionY = point.y + point.tx * side * distance, slot = cellIndex(context, positionX, positionY);
        if (slot >= 0 && (context.wclass[slot] === WATER_CLASS.SHALLOW || context.wclass[slot] === WATER_CLASS.BANK) && !(context.mask[slot] & MASK.ROAD)) addDecor(context, 'reeds', positionX, positionY, rng.next() * TAU);
      }
    }
  };
  for (const rv of context.rivers) edgeWalk(rv.pts, rv.half - 8);
  for (const lk of context.lakes) edgeWalk([...lk.poly, lk.poly[0]], 0);
}

/** Pressure ridges of ice along frozen lake shores. */
function iceRidges(context: Context) {
  const rng = context.rng;
  for (const lk of context.lakes) {
    if (!lk.frozen) continue;
    for (let slot = 0, count = rng.int(...WATER.iceRidges); slot < count; slot++) {
      const index = rng.int(0, lk.poly.length - 1), [positionX, positionY] = lk.poly[index], [nx, ny] = lk.poly[(index + 1) % lk.poly.length];
      const ang = Math.atan2(ny - positionY, nx - positionX), out = rng.range(...WATER.iceRidgeOff), ox = -Math.sin(ang) * out, oy = Math.cos(ang) * out;
      const cx = (positionX + nx) / 2, cy = (positionY + ny) / 2, dir = Math.hypot(cx + ox - lk.x, cy + oy - lk.y) > Math.hypot(cx - lk.x, cy - lk.y) ? -1 : 1;
      place(context, 'icewall', { x: cx + ox * dir, y: cy + oy * dir, rot: ang + rng.range(-0.3, 0.3) }, { forbid: MASK.ROAD | MASK.KEEP });
    }
  }
}

/** Battlefield leftovers: burned-out wrecks in the open and debris thrown around the shell craters. */
function leftovers(context: Context) {
  const rng = context.rng, WRECK = NATURE.wreck, forbid = MASK.WATER | MASK.ROAD | MASK.KEEP | MASK.FIELD | MASK.PAVED | MASK.SITE;
  for (let slot = 0, step = 0, count = perArea(context, context.biome.nature.wrecks || 0); slot < count && step < count * 10; step++) {
    const positionX = rng.range(150, context.w - 150), positionY = rng.range(150, context.h - 150);
    if (inSettlement(context, positionX, positionY)) continue;
    const scenery = place(
      context, 'wreck',
      { x: positionX, y: positionY, rot: rng.next() * TAU, hw: rng.range(...WRECK.hw), hh: rng.range(...WRECK.hh), height: rng.range(...WRECK.h) },
      { forbid }
    );
    if (!scenery) continue;
    slot++;
    strew(context, ['debris', 'tire', 'rubble'], 3, positionX, positionY, scenery.hw! + 40, scenery.hh! + 40);
    if (rng.chance(0.3)) addDecor(context, 'skeleton', positionX + rng.range(-60, 60), positionY + rng.range(-60, 60), rng.next() * TAU);
  }
  for (const circle of context.craters) {
    for (let offset = 0, count = rng.int(...NATURE.craterDebris); offset < count; offset++) {
      const angle = rng.next() * TAU, distance = circle.r * rng.range(0.9, 1.4);
      addDecor(context, rng.pick(['rubble', 'debris', 'rubble']), circle.x + Math.cos(angle) * distance, circle.y + Math.sin(angle) * distance, rng.next() * TAU);
    }
  }
}

/** Grow all nature (after settlements and set pieces so they keep their space). */
export function* growNature(context: Context) {
  leftovers(context);
  iceRidges(context);
  yield* rocks(context);
  if (context.biomeId === 'hive') yield* growHive(context, relic);
  yield* forests(context);
  yield* bushes(context);
  yield* groundCover(context);
  reeds(context);
}
