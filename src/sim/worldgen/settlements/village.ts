import type { Context, Settlement } from '../types.ts';
// Village: organic lanes from a square, houses with yards and gardens along every road in reach, a church on the square,
// a water tower at the edge, benches and lamps, fields between the lanes (farmland fills them later).
import { VILLAGE, ROADS } from '../../../config/world/worldgen.ts';
import { TAU } from '../../../core/math.ts';
import { MASK, maskAt, inArena } from '../context.ts';
import { addStreet } from '../roads.ts';
import { pave } from '../surface.ts';
import { place, addDecor } from '../place.ts';
import { lotsAlong, houseLot } from './common.ts';

/** Plan lanes and the ground pad. */
export function plan(site: Settlement, context: Context) {
  const rng = context.rng, count = rng.int(...(site.def.small ? VILLAGE.hamlet : VILLAGE).lanes), a0 = rng.next() * TAU;
  for (let slot = 0; slot < count; slot++) {
    const angle = a0 + (slot / count) * TAU + rng.range(-0.4, 0.4), r0 = VILLAGE.squareHalf * 0.6;
    const pts = lane(context, site.x + Math.cos(angle) * r0, site.y + Math.sin(angle) * r0, angle, Math.min(site.r * 0.85, rng.range(...VILLAGE.laneLen)));
    if (pts.length < 4) continue;
    addStreet(context, VILLAGE.laneKind, pts, { site, lamps: false });
    if (!rng.chance(VILLAGE.branch)) continue;
    const index = rng.int(2, pts.length - 2), [bx, by] = pts[index], [cx, cy] = pts[index - 1];
    const ba = Math.atan2(by - cy, bx - cx) + (rng.chance(0.5) ? 1 : -1) * rng.range(1.1, 1.6);
    const br = lane(context, bx, by, ba, rng.range(...VILLAGE.branchLen));
    if (br.length > 3) addStreet(context, VILLAGE.laneKind, br, { site, lamps: false });
  }
  site.pads.push({ x: site.x, y: site.y, r: site.r * 0.85 });
}

/** A wandering lane from (x, y) heading `a` for up to len (stops at water, keep-outs and the arena edge). */
function lane(context: Context, positionX: number, positionY: number, angle: number, len: number) {
  const rng = context.rng, pts = [[positionX, positionY]];
  for (let step = 0; step < len; step += 60) {
    angle += rng.range(-0.25, 0.25);
    positionX += Math.cos(angle) * 60; positionY += Math.sin(angle) * 60;
    if (!inArena(context, positionX, positionY, 80) || maskAt(context, positionX, positionY) & (MASK.WATER | MASK.KEEP)) break;
    pts.push([positionX, positionY]);
  }
  return pts;
}

/** Build the square, church, houses along every road in reach, cottages between the lanes, the water tower. */
export function* build(site: Settlement, context: Context) {
  const rng = context.rng, hasSquare = !site.def.small && rng.chance(VILLAGE.churchChance), inner = hasSquare ? VILLAGE.squareHalf + 70 : 60;
  if (hasSquare) square(site, context);
  const size = () => ({ hw: rng.range(...VILLAGE.houseHw), hh: rng.range(...VILLAGE.houseHh) });
  for (const rd of context.roads) {
    yield;
    if (rd.kind === 'rail') continue;
    const off = (rd.sidewalk || 0) + (ROADS.shoulder[rd.kind as keyof typeof ROADS.shoulder] || 0) + VILLAGE.setback;
    lotsAlong(context, rd, VILLAGE.frontage, () => off, (positionX, positionY, rot, side) => {
      if (Math.hypot(positionX - site.x, positionY - site.y) > inner) houseLot(context, positionX, positionY, rot, side, size());
    }, { x: site.x, y: site.y, r: site.r });
  }
  const [least, most] = site.def.infill ?? (site.def.small ? VILLAGE.hamlet : VILLAGE).infill;
  for (let slot = 0, count = rng.int(least, most), step = 0; slot < count && step < count * 8; step++) {
    yield;
    const angle = rng.next() * TAU, distance = rng.range(inner + 60, site.r * 0.85), rot = rng.next() * TAU;
    const house = { ...size(), style: rng.pick(['farmhouse', 'cottage', 'timber']), carChance: 0.15 };
    if (houseLot(context, site.x + Math.cos(angle) * distance, site.y + Math.sin(angle) * distance, rot, 1, house)) slot++;
  }
  if (rng.chance(VILLAGE.waterTowerChance)) {
    for (let step = 0; step < 16; step++) {
      const angle = rng.next() * TAU, distance = site.r * rng.range(0.4, 0.9);
      if (place(context, 'watertower', { x: site.x + Math.cos(angle) * distance, y: site.y + Math.sin(angle) * distance })) break;
    }
  }
}

/** Gravel square at the centre with a church on its rim, benches, lamps and flowers. */
function square(site: Settlement, context: Context) {
  const rng = context.rng, radius = VILLAGE.squareHalf;
  pave(context, site.x, site.y, 0, 0, 0, radius, 'gravel', MASK.PAVED);
  for (let step = 0; step < 16; step++) {
    const angle = (step / 16) * TAU + rng.range(0, 0.3), hh = rng.range(80, 100), distance = radius + hh + 10;
    const scenery = place(
      context, 'church',
      { x: site.x + Math.cos(angle) * distance, y: site.y + Math.sin(angle) * distance, rot: angle + Math.PI / 2, hh, style: rng.pick(['stone', 'wood']) }
    );
    if (scenery) break;
  }
  for (let slot = 0; slot < 6; slot++) {
    const angle = (slot / 6) * TAU + rng.range(-0.2, 0.2), positionX = site.x + Math.cos(angle) * radius * 0.8, positionY = site.y + Math.sin(angle) * radius * 0.8;
    addDecor(context, slot % 2 ? 'bench' : 'lamp', positionX, positionY, angle + Math.PI / 2);
    addDecor(context, 'flowers', positionX + Math.cos(angle) * 18, positionY + Math.sin(angle) * 18, angle);
  }
  addDecor(context, 'sign', site.x + radius * 0.3, site.y - radius * 0.3, rng.next() * TAU);
}
