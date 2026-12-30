import type { Context, PieceSpec, Settlement } from '../types.ts';
// Outpost: a walled compound with gates on its axis (roads run through them), corner watchtowers, bunkers, sandbag
// nests at the gates, crates, containers and military trucks. Frost outposts are research stations: prefab huts, a hall,
// a mast and wind turbines.
import { OUTPOST } from '../../../config/world/worldgen.ts';
import { MASK } from '../context.ts';
import { pave } from '../surface.ts';
import { OFF_ROAD, place, addDecor } from '../place.ts';
import { frame, lineOf, xy } from './common.ts';

/** Plan the compound frame and gate ports. */
export function plan(site: Settlement, context: Context) {
  const rng = context.rng;
  const hw = Math.min(rng.range(...OUTPOST.half[0]), site.r * 0.95), hh = Math.min(rng.range(...OUTPOST.half[1]), site.r * 0.8);
  Object.assign(site, { at: frame(site.x, site.y, site.axis!), frameRot: site.axis!, hw, hh, research: context.biomeId === 'frost' });
  site.chord = [site.at(-hw - 90, 0), site.at(hw + 90, 0)];
  site.ports.push(...site.chord);
  site.pads.push({ x: site.x, y: site.y, r: Math.hypot(hw, hh) + 40, blend: 1 });
}

/** Interior pieces [kind, spec] for a military camp and for a frost research station. */
const CAMP = [['bunker', { style: 'concrete' }], ['building', { hw: 70, hh: 46, height: 60, style: 'block' }], ['truck', { style: 'military', turn: true }],
  ['container', { style: 'green' }], ['crates', {}], ['bunker', { style: 'sandbag' }], ['truck', { style: 'tanker' }]];
const RESEARCH = [['building', { hw: 92, hh: 60, style: 'hall' }], ['house', { style: 'prefab', hw: 50, hh: 36 }], ['tower', {}],
  ['house', { style: 'prefab', hw: 50, hh: 36 }], ['greenhouse', { hw: 60, hh: 26 }], ['container', { style: 'white' }], ['crates', {}]];

/** Build walls, towers, bunkers and the yard. */
export function build(site: Settlement, context: Context) {
  const rng = context.rng, { hw, hh } = site, rot = site.frameRot, at = site.at;
  pave(context, site.x, site.y, rot, hw, hh, 0, site.research ? 'gravel' : 'concrete', MASK.PAVED);
  const group = context.groupSeq++, style = rng.pick(OUTPOST.wallStyle), grid = OUTPOST.gate;
  // corner towers first (they touch the walls), then wall runs with gates on the axis ends and one side
  if (rng.chance(OUTPOST.towerChance)) {
    for (const [su, sv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      place(context, 'watchtower', { ...xy(at(su * (hw - 22), sv * (hh - 22))), rot, group }, OFF_ROAD);
    }
  }
  const side = rng.chance(0.5) ? 1 : -1;
  const runs: [number[],number[],boolean][] = [[[-hw, -hh], [hw, -hh], side < 0], [[-hw, hh], [hw, hh], side > 0], [[-hw, -hh], [-hw, hh], true], [[hw, -hh], [hw, hh], true]];
  for (const [[u0, v0], [u1, v1], gate] of runs) {
    lineOf(context, 'wall', ...at(u0, v0), ...at(u1, v1), { style, group, seg: 110, hh: 8, gaps: gate ? [{ t: 0.5, w: grid }] : [], place: OFF_ROAD });
  }
  for (const su of [-1, 1]) {
    for (const sv of [-1, 1]) place(context, 'sandbag', { ...xy(at(su * (hw + 70), sv * (grid / 2 + 40))), rot: rot + Math.PI / 2, hw: 34 }, OFF_ROAD);
  }
  // interior: a 3 x 2 grid of slots, each holding one piece (the placement test keeps lanes between them)
  const slots = [];
  for (const fu of [-1, 0, 1]) for (const fv of [-1, 1]) slots.push(at(fu * (hw - 150) * 0.75, fv * (hh - 130) * 0.62));
  const pieces = (site.research ? RESEARCH : CAMP).slice() as [string, PieceSpec & { turn?: boolean }][];
  if (site.def.tower) pieces.unshift(['tower', {}]);
  for (let slot = 0; slot < slots.length && pieces.length; slot++) {
    const [kind, spec] = pieces.splice(rng.int(0, Math.min(pieces.length - 1, 3)), 1)[0], [positionX, positionY] = slots[slot];
    if (kind === 'crates') {
      const cg = context.groupSeq++;
      for (let offset = 0, count = rng.int(...OUTPOST.crates); offset < count; offset++) {
        place(context, 'crate', { x: positionX + (offset % 3) * 34 - 34, y: positionY + Math.floor(offset / 3) * 34, rot, hw: 16, hh: 16, group: cg }, OFF_ROAD);
      }
    } else {
      place(context, kind, {
        x: positionX + rng.range(-20, 20), y: positionY + rng.range(-20, 20), rot: rot + (spec.turn ? Math.PI / 2 : 0), ...spec, turn: undefined,
      }, OFF_ROAD);
    }
  }
  if (site.research) {
    for (let slot = 0; slot < 3; slot++) {
      place(context, 'turbine', { ...xy(at(-hw - 220 - slot * 170, (slot - 1) * 200)) }, { forbid: OFF_ROAD.forbid, outside: true });
    }
  }
  for (let slot = 0; slot < 8; slot++) {
    addDecor(context, rng.pick(['barrel', 'cone', 'barrel', 'debris']), ...at(rng.range(-hw, hw) * 0.85, rng.range(-hh, hh) * 0.85), rng.next() * 6);
  }
  for (const [su, sv] of [[-1, -1], [1, 1], [-1, 1], [1, -1]]) addDecor(context, 'lamp', ...at(su * (hw - 60), sv * (hh - 60)), rot);
  addDecor(context, 'sign', ...at(hw + 50, grid / 2 + 20), rot);
}
