import type { Context } from './types.ts';
// The name of a whole field in free play (a root and a word for the kind of land, T.places; the nights have theirs from the story, T.maps) and its zones:
// settlements, lakes, rivers, forests, fields, the canyon, a hill and the open wastes. A zone has no name: it is for the ear and for what the radio says of it.
import { ZONES } from '../../config/world/worldgen.ts';
import { SLICE } from '../../config/game.ts';
import { T } from '../../text/index.ts';
import { polyDist } from './grid.ts';
import { inArena, perArea } from './context.ts';

/** What the land of this map is called. */
export function regionName({ rng, biomeId }: Context) {
  const { roots, regions, join } = T.places;
  return join(rng.pick(roots), rng.pick(regions[biomeId as keyof typeof regions]));
}

/** Greedy clusters of points: up to `max` centres with at least `min` points within `r`, `sep` apart. */
function* clusters(points: readonly (readonly number[])[], radius: number, min: number, sep: number, max: number) {
  const out = [], left = points.slice();
  while (out.length < max && left.length) {
    yield;
    let best = null, bn = 0;
    for (let index = 0, slot = 0; index < left.length; index += Math.max(1, Math.floor(left.length / 200)), slot++) {
      if (slot % SLICE.obstacles === 0) yield;
      const [positionX, positionY] = left[index], count = left.reduce((column, [px, py]) => column + Number((px - positionX) ** 2 + (py - positionY) ** 2 < radius * radius), 0);
      if (count > bn) { bn = count; best = [positionX, positionY]; }
    }
    if (!best || bn < min) break;
    const near = left.filter(([px, py]) => (px - best[0]) ** 2 + (py - best[1]) ** 2 < radius * radius);
    const cx = near.reduce((sum, point) => sum + point[0], 0) / near.length, cy = near.reduce((sum, point) => sum + point[1], 0) / near.length;
    out.push([cx, cy]);
    for (let index = left.length - 1; index >= 0; index--) if ((left[index][0] - cx) ** 2 + (left[index][1] - cy) ** 2 < sep * sep) left.splice(index, 1);
  }
  return out;
}

/** Build map.zones; every settlement and its zone get the same `place`, by which its guns know whose they are. */
export function* buildZones(context: Context) {
  const zones: Context['zones'] = [];
  const add = (kind: string, positionX: number, positionY: number, radius: number, place?: string) => zones.push({ kind, place, x: Math.round(positionX), y: Math.round(positionY), r: Math.round(radius) });
  for (const [slot, settlement] of context.sites.entries()) {
    settlement.place = `site${slot}`;
    add(settlement.type, settlement.x, settlement.y, settlement.type === 'city' && settlement.metro ? Math.min(context.w, context.h) / 2 : settlement.r, settlement.place);
  }
  for (const lake of context.lakes) add('lake', lake.x, lake.y, lake.r);
  for (const rv of context.rivers) {
    const inside = rv.pts.filter(([positionX, positionY]) => inArena(context, positionX, positionY, 200));
    if (!inside.length) continue;
    const [positionX, positionY] = inside.reduce((values, point) => (Math.hypot(point[0] - context.w / 2, point[1] - context.h / 2) < Math.hypot(values[0] - context.w / 2, values[1] - context.h / 2) ? point : values));
    add('river', positionX, positionY, ZONES.river);
  }
  const trees = context.forests.map((scenery) => [scenery.x, scenery.y]);
  for (const [positionX, positionY] of yield* clusters(trees, ZONES.forest.r, ZONES.forest.min, ZONES.forest.sep, perArea(context, ZONES.forest.max))) add('forest', positionX, positionY, ZONES.forest.r);
  const fields = context.fields.filter((field) => inArena(context, field.x, field.y)).map((field) => [field.x, field.y]);
  for (const [positionX, positionY] of yield* clusters(fields, ZONES.field.r, ZONES.field.min, ZONES.field.sep, perArea(context, ZONES.field.max))) add('field', positionX, positionY, ZONES.field.r);
  if (context.recipe.special?.canyon || context.biomeId === 'badlands') add('canyon', context.w / 2, context.h / 2, Math.min(context.w, context.h) * 0.45);
  const hill = context.hills.reduce<Context['hills'][number] | null>((middle, circle) => (!middle || circle.h > middle.h ? circle : middle), null);
  if (hill && !context.sites.some((settlement) => Math.hypot(settlement.x - hill.x, settlement.y - hill.y) < settlement.r)) add('hill', hill.x, hill.y, hill.r);
  if (['ashplain', 'badlands', 'frost', 'hive'].includes(context.biomeId)) {
    for (let step = 0; step < 30; step++) {
      const positionX = context.rng.range(0.2, 0.8) * context.w, positionY = context.rng.range(0.2, 0.8) * context.h;
      if (zones.every((zone) => Math.hypot(zone.x - positionX, zone.y - positionY) > zone.r + ZONES.waste * 0.6) && context.rivers.every((rv) => polyDist(rv.pts, positionX, positionY) > ZONES.waste)) {
        add('wasteland', positionX, positionY, ZONES.waste);
        break;
      }
    }
  }
  return zones;
}
