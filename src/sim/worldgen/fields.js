// Crop fields: painted 'field' ground with decor crop rows (len = row piece), fences with a gate on some edges, haystacks
// and bales on harvested fields, wind-break tree rows. Farmsteads and villages ask for fields; farmland fills the gaps.
import { FIELDS, NATURE } from '../../config/worldgen.js';
import { M } from './context.js';
import { stampShape } from './grid.js';
import { pave } from './surface.js';
import { occNear } from './occupancy.js';
import { OFF_ROAD, shapeGap, place, addDecor } from './place.js';
import { frame, lineOf } from './settlements/common.js';
import { forestDensity } from './nature.js';

/** Is the oriented rectangle free for a field (no water, roads, keep-outs, paving, other fields or obstacles)? */
function fieldFree(ctx, cx, cy, rot, hw, hh) {
  let bad = 0;
  const forbid = M.WATER | M.ROAD | M.PAVED | M.FIELD | M.SITE | M.BANK;
  stampShape(ctx.grid, cx, cy, rot, hw, hh, 0, FIELDS.margin, (i) => { bad |= ctx.mask[i] & forbid; });
  if (bad || cx - hw < 40 || cy - hh < 40 || cx + hw > ctx.w - 40 || cy + hh > ctx.h - 40) return false;
  const box = { shape: 'box', x: cx, y: cy, rot, hw: hw + 20, hh: hh + 20 };
  return !occNear(ctx.occ, box, 0, (p) => shapeGap(box, p) < 0);
}

/** Lay out a field if the rectangle is free; style = crop style or 'hay' for a harvested one. Returns the field or null. */
export function tryField(ctx, cx, cy, rot, hw, hh, style) {
  if (!fieldFree(ctx, cx, cy, rot, hw, hh)) return null;
  const rng = ctx.rng, F = FIELDS, at = frame(cx, cy, rot);
  const kind = style ?? (rng.chance(F.hayChance * 0.5) ? 'hay' : rng.weighted(F.styles));
  pave(ctx, cx, cy, rot, hw, hh, 0, kind === 'dead' || kind === 'hay' ? 'dirt' : 'field', M.FIELD);
  if (kind === 'hay') {
    for (let k = 0, n = rng.int(...F.haystacks); k < n; k++) {
      const [x, y] = at(rng.range(-hw, hw) * 0.8, rng.range(-hh, hh) * 0.8);
      place(ctx, 'haystack', { x, y }, OFF_ROAD);
    }
    for (let k = 0, n = rng.int(...F.haybales); k < n; k++) {
      const [x, y] = at(rng.range(-hw, hw) * 0.9, rng.range(-hh, hh) * 0.9);
      addDecor(ctx, 'haybale', x, y, rng.next() * 6);
    }
  } else {
    for (let v = -hh + F.rowGap / 2; v < hh; v += F.rowGap) {
      for (let u = -hw; u < hw - 20; u += F.rowLen) {
        const len = Math.min(F.rowLen - 6, hw - u), [x, y] = at(u + len / 2 + rng.range(-F.rowJitter, F.rowJitter), v);
        addDecor(ctx, 'crop', x, y, rot, { len: Math.round(len), style: kind });
      }
    }
  }
  const sides = [[0, -1], [0, 1], [-1, 0], [1, 0]];
  for (const [su, sv] of sides) {
    if (!rng.chance(F.fenceChance * 0.5)) continue;
    const horiz = su === 0, L = horiz ? hw : hh, o = horiz ? hh + 12 : hw + 12;
    const [ax, ay] = horiz ? at(-L, sv * o) : at(su * o, -L), [bx, by] = horiz ? at(L, sv * o) : at(su * o, L);
    lineOf(ctx, 'fence', ax, ay, bx, by, { style: rng.pick(['wood', 'wood', 'barbed']), gaps: [{ t: rng.range(0.25, 0.75), w: F.fenceGap }] });
  }
  if (rng.chance(F.windbreak)) {
    const sv = rng.chance(0.5) ? 1 : -1;
    for (let u = -hw + 40; u < hw; u += NATURE.treeStep + 10) {
      const [x, y] = at(u, sv * (hh + 70));
      place(ctx, 'tree', { x, y, style: rng.pick(ctx.biome.nature.trees) });
    }
  }
  const f = { x: cx, y: cy, rot, hw, hh, style: kind };
  ctx.fields.push(f);
  return f;
}

/** Direction of the road segment nearest to (x, y) (or the map's farm angle when no road is near). */
function nearestRoadAngle(ctx, x, y) {
  let best = Infinity, ang = ctx.farmAngle ??= ctx.rng.next() * Math.PI;
  for (const rd of ctx.roads) {
    if (rd.kind === 'rail') continue;
    for (let i = 1; i < rd.pts.length; i += 2) {
      const [ax, ay] = rd.pts[i - 1], [bx, by] = rd.pts[i], d = (ax - x) ** 2 + (ay - y) ** 2;
      if (d < best) { best = d; ang = Math.atan2(by - ay, bx - ax); }
    }
  }
  return best < FIELDS.alignReach ** 2 ? ang : ctx.farmAngle;
}

/** Patchwork of fields over open farmland (not where forests will grow), aligned to the nearest road. */
export function* fillFields(ctx, count) {
  const rng = ctx.rng, F = FIELDS;
  for (let t = 0, made = 0; t < count * F.tries && made < count; t++) {
    yield;
    const x = rng.range(150, ctx.w - 150), y = rng.range(150, ctx.h - 150);
    if (forestDensity(ctx, x, y) > ctx.biome.nature.forestAt - F.forestEdge) continue;
    const rot = nearestRoadAngle(ctx, x, y), hw = rng.range(...F.size[0]), hh = rng.range(...F.size[1]);
    for (const k of F.shrink) if (tryField(ctx, x, y, rot, hw * k, hh * k)) { made++; break; }
  }
}
