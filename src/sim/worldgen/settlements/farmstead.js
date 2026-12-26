// Farmstead: a fenced dirt yard with farmhouse, barn and silos, greenhouses, haystacks and farm vehicles, fields around it.
import { FARMSTEAD, FIELDS, OBSTACLE_SIZE } from '../../../config/worldgen.js';
import { M } from '../context.js';
import { pave } from '../surface.js';
import { OFF_ROAD, place, compound, commitCompound, addDecor } from '../place.js';
import { tryField } from '../fields.js';
import { frame, lineOf, addCar, xy } from './common.js';

/** Plan the yard (gate port on the front side). */
export function plan(site, ctx) {
  const rng = ctx.rng, F = FARMSTEAD;
  const k = site.def.small ? F.smallYard : 1;
  site.yard = { hw: rng.range(...F.yardHalf) * k, hh: rng.range(...F.yardHalf) * 0.85 * k };
  site.at = frame(site.x, site.y, site.rot);
  site.ports.push(site.at(0, -site.yard.hh - 30));
  site.passBy = site.at(0, -site.yard.hh - 90);
  site.pads.push({ x: site.x, y: site.y, r: Math.max(site.yard.hw, site.yard.hh) + 60, blend: 0.9 });
}

/** Build yard, buildings, vehicles, fence and fields (laid out with the gap rule in mind: 64+ between pieces). */
export function build(site, ctx) {
  const rng = ctx.rng, F = FARMSTEAD, { hw, hh } = site.yard, at = site.at, rot = site.rot, G = F.gap;
  pave(ctx, site.x, site.y, rot, hw, hh, 0, 'dirt', M.PAVED);
  // front row: farmhouse left, vehicles right; back row: greenhouses left, barn with its silos right
  const fh = { hw: 54, hh: 40 };
  place(ctx, 'house', { ...xy(at(-hw + G + fh.hw, -hh + G + fh.hh)), rot, style: 'farmhouse', ...fh }, OFF_ROAD);
  const bw = rng.range(...OBSTACLE_SIZE.barn.hw), bh = rng.range(...OBSTACLE_SIZE.barn.hh), sr = rng.range(...OBSTACLE_SIZE.silo.r);
  const n = rng.int(...F.silos), bu = hw - G - 2 * sr - bw, bv = hh - G - bh, c = compound(ctx);
  c.add('barn', { ...xy(at(bu, bv)), rot, hw: bw, hh: bh, style: rng.pick(F.barnStyle) });
  for (let k = 0; k < n && sr * (2 * k + 1) < 2 * bh + 2 * sr; k++) {
    c.add('silo', { ...xy(at(bu + bw + sr, bv + bh - sr - k * 2 * sr)), r: sr, style: 'grain' });
  }
  commitCompound(ctx, c, OFF_ROAD);
  for (let k = 0, m = rng.int(...F.greenhouses), u = -hw + G + 60; k < m && u + 60 < bu - bw - G; k++, u += 120 + G) {
    place(ctx, 'greenhouse', { ...xy(at(u, hh - G - 26)), rot, hw: 60, hh: 26 }, OFF_ROAD);
  }
  for (let k = 0, m = rng.int(...F.vehicles); k < m; k++) {
    const [vx, vy] = at(rng.range(0, 0.6) * hw, -hh + G + 40 + rng.range(-10, 30));
    if (k === 0) place(ctx, 'truck', { x: vx, y: vy, rot: rot + rng.range(-0.4, 0.4), style: 'cargo' }, OFF_ROAD);
    else addCar(ctx, vx, vy, rot + rng.range(-1, 1), { style: 'pickup', place: OFF_ROAD });
  }
  const hayG = ctx.groupSeq++;
  for (let k = 0, m = rng.int(...F.haystacks); k < m; k++) {
    place(ctx, 'haystack', { ...xy(at(hw + 70 + (k % 2) * 40, -hh * 0.5 + Math.floor(k / 2) * 40)), r: 20, group: hayG }, OFF_ROAD);
  }
  for (let k = 0; k < 6; k++) {
    const [dx, dy] = at(rng.range(-hw, hw) * 0.9, rng.range(-hh, hh) * 0.9);
    addDecor(ctx, rng.pick(['haybale', 'barrel', 'tire', 'log']), dx, dy, rng.next() * 6);
  }
  // fence with a front gate and a side gate
  const edges = [[[-hw, -hh], [hw, -hh], 0.5], [[hw, -hh], [hw, hh], rng.range(0.3, 0.7)], [[hw, hh], [-hw, hh], -1], [[-hw, hh], [-hw, -hh], -1]];
  const group = ctx.groupSeq++;
  for (const [[ux0, vy0], [ux1, vy1], gate] of edges) {
    const [ax, ay] = at(ux0, vy0), [bx2, by2] = at(ux1, vy1);
    lineOf(ctx, 'fence', ax, ay, bx2, by2, { style: 'wood', group, gaps: gate >= 0 ? [{ t: gate, w: 150 }] : [], place: OFF_ROAD });
  }
  // fields around the yard
  for (let k = 0, n = rng.int(...F.fields), side = rng.int(0, 3); k < n; k++, side = (side + 1) % 4) {
    const fw = rng.range(...FIELDS.size[0]), fh = rng.range(...FIELDS.size[1]);
    const off = side % 2 === 0 ? [0, (side === 0 ? -1 : 1) * (hh + fh + 120)] : [(side === 1 ? 1 : -1) * (hw + fw + 120), 0];
    const [fx, fy] = at(off[0], off[1]);
    tryField(ctx, fx, fy, rot, fw, fh);
  }
}
