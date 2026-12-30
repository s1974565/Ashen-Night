import type { Context, Settlement } from '../types.ts';
// Farmstead: a fenced dirt yard with farmhouse, barn and silos, greenhouses, haystacks and farm vehicles, fields around it.
import { FARMSTEAD, FIELDS, OBSTACLE_SIZE } from '../../../config/world/worldgen.ts';
import { MASK } from '../context.ts';
import { pave } from '../surface.ts';
import { OFF_ROAD, place, compound, commitCompound, addDecor } from '../place.ts';
import { tryField } from '../fields.ts';
import { frame, lineOf, addCar, xy } from './common.ts';

/** Plan the yard (gate port on the front side). */
export function plan(site: Settlement, context: Context) {
  const rng = context.rng;
  const slot = site.def.small ? FARMSTEAD.smallYard : 1;
  site.yard = { hw: rng.range(...FARMSTEAD.yardHalf) * slot, hh: rng.range(...FARMSTEAD.yardHalf) * 0.85 * slot };
  site.at = frame(site.x, site.y, site.rot);
  site.ports.push(site.at(0, -site.yard.hh - 30));
  site.passBy = site.at(0, -site.yard.hh - 90);
  site.pads.push({ x: site.x, y: site.y, r: Math.max(site.yard.hw, site.yard.hh) + 60, blend: 0.9 });
}

/** Build yard, buildings, vehicles, fence and fields (laid out with the gap rule in mind: 64+ between pieces). */
export function build(site: Settlement, context: Context) {
  const rng = context.rng, { hw, hh } = site.yard, at = site.at, rot = site.rot, gap = FARMSTEAD.gap;
  pave(context, site.x, site.y, rot, hw, hh, 0, 'dirt', MASK.PAVED);
  // front row: farmhouse left, vehicles right; back row: greenhouses left, barn with its silos right
  const fh = { hw: 54, hh: 40 };
  place(context, 'house', { ...xy(at(-hw + gap + fh.hw, -hh + gap + fh.hh)), rot, style: 'farmhouse', ...fh }, OFF_ROAD);
  const bw = rng.range(...OBSTACLE_SIZE.barn.hw), bh = rng.range(...OBSTACLE_SIZE.barn.hh), sr = rng.range(...OBSTACLE_SIZE.silo.r);
  const count = rng.int(...FARMSTEAD.silos), bu = hw - gap - 2 * sr - bw, bv = hh - gap - bh, otherCompound = compound(context);
  otherCompound.add('barn', { ...xy(at(bu, bv)), rot, hw: bw, hh: bh, style: rng.pick(FARMSTEAD.barnStyle) });
  for (let slot = 0; slot < count && sr * (2 * slot + 1) < 2 * bh + 2 * sr; slot++) {
    otherCompound.add('silo', { ...xy(at(bu + bw + sr, bv + bh - sr - slot * 2 * sr)), r: sr, style: 'grain' });
  }
  commitCompound(context, otherCompound, OFF_ROAD);
  for (let slot = 0, index = rng.int(...FARMSTEAD.greenhouses), offsetX = -hw + gap + 60; slot < index && offsetX + 60 < bu - bw - gap; slot++, offsetX += 120 + gap) {
    place(context, 'greenhouse', { ...xy(at(offsetX, hh - gap - 26)), rot, hw: 60, hh: 26 }, OFF_ROAD);
  }
  for (let slot = 0, index = rng.int(...FARMSTEAD.vehicles); slot < index; slot++) {
    const [vx, vy] = at(rng.range(0, 0.6) * hw, -hh + gap + 40 + rng.range(-10, 30));
    if (slot === 0) place(context, 'truck', { x: vx, y: vy, rot: rot + rng.range(-0.4, 0.4), style: 'cargo' }, OFF_ROAD);
    else addCar(context, vx, vy, rot + rng.range(-1, 1), { style: 'pickup', place: OFF_ROAD });
  }
  const hayG = context.groupSeq++;
  for (let slot = 0, index = rng.int(...FARMSTEAD.haystacks); slot < index; slot++) {
    place(context, 'haystack', { ...xy(at(hw + 70 + (slot % 2) * 40, -hh * 0.5 + Math.floor(slot / 2) * 40)), r: 20, group: hayG }, OFF_ROAD);
  }
  for (let slot = 0; slot < 6; slot++) {
    const [dx, dy] = at(rng.range(-hw, hw) * 0.9, rng.range(-hh, hh) * 0.9);
    addDecor(context, rng.pick(['haybale', 'barrel', 'tire', 'log']), dx, dy, rng.next() * 6);
  }
  // fence with a front gate and a side gate
  const edges: [number[],number[],number][] = [[[-hw, -hh], [hw, -hh], 0.5], [[hw, -hh], [hw, hh], rng.range(0.3, 0.7)], [[hw, hh], [-hw, hh], -1], [[-hw, hh], [-hw, -hh], -1]];
  const group = context.groupSeq++;
  for (const [[ux0, vy0], [ux1, vy1], gate] of edges) {
    const [ax, ay] = at(ux0, vy0), [bx2, by2] = at(ux1, vy1);
    lineOf(context, 'fence', ax, ay, bx2, by2, { style: 'wood', group, gaps: gate >= 0 ? [{ t: gate, w: 150 }] : [], place: OFF_ROAD });
  }
  // fields around the yard
  for (let slot = 0, count = rng.int(...FARMSTEAD.fields), side = rng.int(0, 3); slot < count; slot++, side = (side + 1) % 4) {
    const fw = rng.range(...FIELDS.size[0]), fh = rng.range(...FIELDS.size[1]);
    const off = side % 2 === 0 ? [0, (side === 0 ? -1 : 1) * (hh + fh + 120)] : [(side === 1 ? 1 : -1) * (hw + fw + 120), 0];
    const [fx, fy] = at(off[0], off[1]);
    tryField(context, fx, fy, rot, fw, fh);
  }
}
