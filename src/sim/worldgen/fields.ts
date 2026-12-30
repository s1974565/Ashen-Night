import type { Context } from './types.ts';
// Crop fields: painted 'field' ground with decor crop rows (len = row piece), fences with a gate on some edges, haystacks
// and bales on harvested fields, wind-break tree rows. Farmsteads and villages ask for fields; farmland fills the gaps.
import { FIELDS, NATURE } from '../../config/world/worldgen.ts';
import { MASK } from './context.ts';
import { stampShape } from './grid.ts';
import { pave } from './surface.ts';
import { occNear } from './occupancy.ts';
import { OFF_ROAD, shapeGap, place, addDecor } from './place.ts';
import { frame, lineOf } from './settlements/common.ts';
import { forestDensity } from './nature.ts';

/** Is the oriented rectangle free for a field (no water, roads, keep-outs, paving, other fields or obstacles)? */
function fieldFree(context: Context, cx: number, cy: number, rot: number, hw: number, hh: number) {
  let bad = 0;
  const forbid = MASK.WATER | MASK.ROAD | MASK.PAVED | MASK.FIELD | MASK.SITE | MASK.BANK;
  stampShape(context.grid, cx, cy, rot, hw, hh, 0, FIELDS.margin, (index) => { bad |= context.mask[index] & forbid; });
  if (bad || cx - hw < 40 || cy - hh < 40 || cx + hw > context.w - 40 || cy + hh > context.h - 40) return false;
  const box = { shape: 'box' as const, x: cx, y: cy, rot, hw: hw + 20, hh: hh + 20 };
  return !occNear(context.occ, box, 0, (scenery) => shapeGap(box, scenery) < 0);
}

/** Lay out a field if the rectangle is free; style = crop style or 'hay' for a harvested one. Returns the field or null. */
export function tryField(context: Context, cx: number, cy: number, rot: number, hw: number, hh: number, style?: string) {
  if (!fieldFree(context, cx, cy, rot, hw, hh)) return null;
  const rng = context.rng, at = frame(cx, cy, rot);
  const kind = style ?? (rng.chance(FIELDS.hayChance * 0.5) ? 'hay' : rng.weighted(FIELDS.styles));
  pave(context, cx, cy, rot, hw, hh, 0, kind === 'dead' || kind === 'hay' ? 'dirt' : 'field', MASK.FIELD);
  if (kind === 'hay') {
    for (let slot = 0, count = rng.int(...FIELDS.haystacks); slot < count; slot++) {
      const [positionX, positionY] = at(rng.range(-hw, hw) * 0.8, rng.range(-hh, hh) * 0.8);
      place(context, 'haystack', { x: positionX, y: positionY }, OFF_ROAD);
    }
    for (let slot = 0, otherCount = rng.int(...FIELDS.haybales); slot < otherCount; slot++) {
      const [positionX, positionY] = at(rng.range(-hw, hw) * 0.9, rng.range(-hh, hh) * 0.9);
      addDecor(context, 'haybale', positionX, positionY, rng.next() * 6);
    }
  } else {
    for (let offsetY = -hh + FIELDS.rowGap / 2; offsetY < hh; offsetY += FIELDS.rowGap) {
      for (let offsetX = -hw; offsetX < hw - 20; offsetX += FIELDS.rowLen) {
        const len = Math.min(FIELDS.rowLen - 6, hw - offsetX), [positionX, positionY] = at(offsetX + len / 2 + rng.range(-FIELDS.rowJitter, FIELDS.rowJitter), offsetY);
        addDecor(context, 'crop', positionX, positionY, rot, { len: Math.round(len), style: kind });
      }
    }
  }
  const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  for (const [su, sv] of sides) {
    if (!rng.chance(FIELDS.fenceChance * 0.5)) continue;
    const horiz = su === 0, length = horiz ? hw : hh, item = horiz ? hh + 12 : hw + 12;
    const [ax, ay] = horiz ? at(-length, sv * item) : at(su * item, -length), [bx, by] = horiz ? at(length, sv * item) : at(su * item, length);
    lineOf(context, 'fence', ax, ay, bx, by, { style: rng.pick(['wood', 'wood', 'barbed']), gaps: [{ t: rng.range(0.25, 0.75), w: FIELDS.fenceGap }] });
  }
  if (rng.chance(FIELDS.windbreak)) {
    const sv = rng.chance(0.5) ? 1 : -1;
    for (let offsetX = -hw + 40; offsetX < hw; offsetX += NATURE.treeStep + 10) {
      const [positionX, positionY] = at(offsetX, sv * (hh + 70));
      place(context, 'tree', { x: positionX, y: positionY, style: rng.pick(context.biome.nature.trees) });
    }
  }
  const point = { x: cx, y: cy, rot, hw, hh, style: kind };
  context.fields.push(point);
  return point;
}

/** Direction of the road segment nearest to (x, y) (or the map's farm angle when no road is near). */
function nearestRoadAngle(context: Context, positionX: number, positionY: number) {
  let best = Infinity, ang = context.farmAngle ??= context.rng.next() * Math.PI;
  for (const rd of context.roads) {
    if (rd.kind === 'rail') continue;
    for (let index = 1; index < rd.pts.length; index += 2) {
      const [ax, ay] = rd.pts[index - 1], [bx, by] = rd.pts[index], distance = (ax - positionX) ** 2 + (ay - positionY) ** 2;
      if (distance < best) { best = distance; ang = Math.atan2(by - ay, bx - ax); }
    }
  }
  return best < FIELDS.alignReach ** 2 ? ang : context.farmAngle;
}

/** Patchwork of fields over open farmland (not where forests will grow), aligned to the nearest road. */
export function* fillFields(context: Context, count: number) {
  const rng = context.rng;
  for (let step = 0, made = 0; step < count * FIELDS.tries && made < count; step++) {
    yield;
    const positionX = rng.range(150, context.w - 150), positionY = rng.range(150, context.h - 150);
    if (forestDensity(context, positionX, positionY) > context.biome.nature.forestAt - FIELDS.forestEdge) continue;
    const rot = nearestRoadAngle(context, positionX, positionY), hw = rng.range(...FIELDS.size[0]), hh = rng.range(...FIELDS.size[1]);
    for (const slot of FIELDS.shrink) if (tryField(context, positionX, positionY, rot, hw * slot, hh * slot)) { made++; break; }
  }
}
