// Village: organic lanes from a square, houses with yards and gardens along every road in reach, a church on the square,
// a water tower at the edge, benches and lamps, fields between the lanes (farmland fills them later).
import { VILLAGE, ROADS } from '../../../config/worldgen.js';
import { TAU } from '../../../core/math.js';
import { M, maskAt, inArena } from '../context.js';
import { addStreet } from '../roads.js';
import { pave } from '../surface.js';
import { place, addDecor } from '../place.js';
import { lotsAlong, houseLot } from './common.js';

/** Plan lanes and the ground pad. */
export function plan(site, ctx) {
  const rng = ctx.rng, V = VILLAGE, n = rng.int(...(site.def.small ? V.hamlet : V).lanes), a0 = rng.next() * TAU;
  for (let k = 0; k < n; k++) {
    const a = a0 + (k / n) * TAU + rng.range(-0.4, 0.4), r0 = V.squareHalf * 0.6;
    const pts = lane(ctx, site.x + Math.cos(a) * r0, site.y + Math.sin(a) * r0, a, Math.min(site.r * 0.85, rng.range(...V.laneLen)));
    if (pts.length < 4) continue;
    addStreet(ctx, V.laneKind, pts, { site, lamps: false });
    if (!rng.chance(V.branch)) continue;
    const i = rng.int(2, pts.length - 2), [bx, by] = pts[i], [cx, cy] = pts[i - 1];
    const ba = Math.atan2(by - cy, bx - cx) + (rng.chance(0.5) ? 1 : -1) * rng.range(1.1, 1.6);
    const br = lane(ctx, bx, by, ba, rng.range(...V.branchLen));
    if (br.length > 3) addStreet(ctx, V.laneKind, br, { site, lamps: false });
  }
  site.pads.push({ x: site.x, y: site.y, r: site.r * 0.85 });
}

/** A wandering lane from (x, y) heading `a` for up to len (stops at water, keep-outs and the arena edge). */
function lane(ctx, x, y, a, len) {
  const rng = ctx.rng, pts = [[x, y]];
  for (let s = 0; s < len; s += 60) {
    a += rng.range(-0.25, 0.25);
    x += Math.cos(a) * 60; y += Math.sin(a) * 60;
    if (!inArena(ctx, x, y, 80) || maskAt(ctx, x, y) & (M.WATER | M.KEEP)) break;
    pts.push([x, y]);
  }
  return pts;
}

/** Build the square, church, houses along every road in reach, cottages between the lanes, the water tower. */
export function* build(site, ctx) {
  const rng = ctx.rng, V = VILLAGE, hasSquare = !site.def.small && rng.chance(V.churchChance), inner = hasSquare ? V.squareHalf + 70 : 60;
  if (hasSquare) square(site, ctx);
  const size = () => ({ hw: rng.range(...V.houseHw), hh: rng.range(...V.houseHh) });
  for (const rd of ctx.roads) {
    yield;
    if (rd.kind === 'rail') continue;
    const off = (rd.sidewalk || 0) + (ROADS.shoulder[rd.kind] || 0) + V.setback;
    lotsAlong(ctx, rd, V.frontage, () => off, (x, y, rot, side) => {
      if (Math.hypot(x - site.x, y - site.y) > inner) houseLot(ctx, x, y, rot, side, size());
    }, { x: site.x, y: site.y, r: site.r });
  }
  for (let k = 0, n = rng.int(...(site.def.infill ?? (site.def.small ? V.hamlet : V).infill)), t = 0; k < n && t < n * 8; t++) {
    yield;
    const a = rng.next() * TAU, d = rng.range(inner + 60, site.r * 0.85), rot = rng.next() * TAU;
    const house = { ...size(), style: rng.pick(['farmhouse', 'cottage', 'timber']), carChance: 0.15 };
    if (houseLot(ctx, site.x + Math.cos(a) * d, site.y + Math.sin(a) * d, rot, 1, house)) k++;
  }
  if (rng.chance(V.waterTowerChance)) {
    for (let t = 0; t < 16; t++) {
      const a = rng.next() * TAU, d = site.r * rng.range(0.4, 0.9);
      if (place(ctx, 'watertower', { x: site.x + Math.cos(a) * d, y: site.y + Math.sin(a) * d })) break;
    }
  }
}

/** Gravel square at the centre with a church on its rim, benches, lamps and flowers. */
function square(site, ctx) {
  const rng = ctx.rng, R = VILLAGE.squareHalf;
  pave(ctx, site.x, site.y, 0, 0, 0, R, 'gravel', M.PAVED);
  for (let t = 0; t < 16; t++) {
    const a = (t / 16) * TAU + rng.range(0, 0.3), hh = rng.range(80, 100), d = R + hh + 10;
    const o = place(ctx, 'church', { x: site.x + Math.cos(a) * d, y: site.y + Math.sin(a) * d, rot: a + Math.PI / 2, hh, style: rng.pick(['stone', 'wood']) });
    if (o) break;
  }
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * TAU + rng.range(-0.2, 0.2), x = site.x + Math.cos(a) * R * 0.8, y = site.y + Math.sin(a) * R * 0.8;
    addDecor(ctx, k % 2 ? 'bench' : 'lamp', x, y, a + Math.PI / 2);
    addDecor(ctx, 'flowers', x + Math.cos(a) * 18, y + Math.sin(a) * 18, a);
  }
  addDecor(ctx, 'sign', site.x + R * 0.3, site.y - R * 0.3, rng.next() * TAU);
}
