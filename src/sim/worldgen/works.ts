import type { Aim } from '../terrain.ts';
import type { Context, Scenery } from './types.ts';
// The wall around the power complex and the building sites behind it (WORKS): what stands at nightfall, and what is still to go up, which waits off the ground (`camp`, raiseCamp) until its turn.
// Leaves map.anchors.works: {ring {x, y, r}, crews [{work, jobs [{kind, x, y, aim, takes, done, camps [ids of what goes up, in order]}]}], exits [[x, y]], core [{kind, x, y, r}], heads, posts [{x, y, aim}]}.
import { SURFACE_ID } from '../../config/world/catalog.ts';
import { STRUCTURES } from '../../config/game.ts';
import { WORKS, degrees } from '../../config/missions/works.ts';
import { TAU } from '../../core/math.ts';
import { MASK, WATER_CLASS as WATER } from './context.ts';
import { stampShape } from './grid.ts';
import { gunStand } from './gunstand.ts';
import { addDecor, commitObstacle, makeObstacle } from './place.ts';
import { pave } from './surface.ts';

const NORTH = -TAU / 4;

export function buildWorks(context: Context, positionX: number, positionY: number) {
  const mx = positionX + WORKS.ring.at[0], my = positionY + WORKS.ring.at[1], { ring, wall, bank, pit } = WORKS;
  /** The place at `deg` off the north and r from the middle of the ring, `beside` along it: {x, y, aim (outward)}. */
  const at = (deg: number, radius: number, beside = 0, back = 0) => {
    const angle = NORTH + degrees(deg), cosine = Math.cos(angle), sine = Math.sin(angle);
    return { x: mx + cosine * (radius - back) - sine * beside, y: my + sine * (radius - back) + cosine * beside, aim: angle };
  };
  const put = (style: string, { x: offsetX, y: offsetY, aim }: Aim, hw: number, hh: number, height: number, group: number, extra: Partial<Scenery> = {}) => {
    const scenery = makeObstacle(context, 'wall', { x: offsetX, y: offsetY, rot: aim + TAU / 4, hw, hh, height, style, shots: false, group });
    Object.assign(scenery, extra);
    context.fixed.add(commitObstacle(context, scenery));
    return scenery;
  };

  // the outer wall, all the way round; the road from the south runs up to a gate of plate that is welded shut tonight
  const each = 360 / ring.pieces, half = Math.tan(degrees(each / 2)) * (ring.r + ring.hh) + 1, group = context.groupSeq++;
  for (let slot = 0; slot < ring.pieces; slot++) put(slot * each === 180 ? 'plantgate' : 'plant', at(slot * each, ring.r), half, ring.hh, ring.height, group);
  for (const deg of WORKS.crewed) context.strongpoint.push(gunStand(context, at(deg, ring.r, 0, WORKS.gunBack), WORKS.stand));
  for (let deg = 0; deg < 360; deg += 24) { const point = at(deg + 3, ring.r, 0, 96); addDecor(context, 'lamp', point.x, point.y, point.aim + TAU / 2); }
  stampShape(context.grid, mx, my, 0, 0, 0, ring.r + ring.open, 0, (index, within) => {
    const distance = ring.r + ring.open + within, out = distance - ring.r;
    if (out < -430) return;
    context.mask[index] |= MASK.KEEP | MASK.PAVED;
    if (context.wclass[index] >= WATER.SHALLOW || context.mask[index] & MASK.ROAD) return;
    if (Math.abs(out) < 46) pave1(context, index, 'gravel');
    else if (out < 0 && context.rng.chance(0.75)) pave1(context, index, out < -300 ? 'gravel' : 'dirt');
  });

  // the core
  const core = WORKS.core.map(([kind, offsetX, offsetY, otherRadius]) => {
    const { radius } = STRUCTURES[kind], center = { kind, x: positionX + offsetX, y: positionY + offsetY, r: otherRadius };
    pave(context, center.x, center.y, 0, 0, 0, otherRadius + 24, 'concrete', MASK.PAVED);
    const face = Math.atan2(context.anchors.player[1] - center.y, context.anchors.player[0] - center.x), [hw, hh, height] = WORKS.solid[kind as keyof typeof WORKS.solid]; // as the model stands (structures.ts)
    put('solid', { x: center.x, y: center.y, aim: face - TAU / 4 }, radius * hw, radius * hh, height, context.groupSeq++, { vital: true });
    return center;
  });

  // the works
  let camp = 0;
  const jobOf = ([kind, deg, radius, takes, done]: [string, number, number, number, number]) => {
    const point = at(deg, radius), site = context.groupSeq++, job = { kind, x: point.x, y: point.y, aim: point.aim, takes, done, camps: [] as string[] };
    pave(context, point.x, point.y, point.aim, 90, 120, 0, 'dirt', MASK.PAVED);
    const parts: [number,number,string,number,number] | null = kind === 'wall' ? [wall.plates, wall.half, 'inner', wall.hh, wall.height] : kind === 'bank' ? [bank.lumps, bank.half, 'bank', bank.hh, bank.height] : null;
    if (parts) {
      const [count, long, style, hh, height] = parts, hw = long / count;
      for (let slot = 0; slot < count; slot++) {
        const id = `works${camp++}`;
        put(style, at(deg, radius, (slot - (count - 1) / 2) * 2 * hw), hw + (kind === 'bank' ? 6 : 0.5), hh, height, site, { camp: id });
        job.camps.push(id);
      }
    }
    if (kind === 'pit') put('solid', point, pit.half, pit.half, pit.up, site, { vital: true });
    if (kind === 'pit') put('rigcrane', { ...at(deg, radius, pit.crane[0] * (deg > 0 ? -1 : 1), pit.crane[1]), aim: point.aim + (deg > 0 ? -0.36 : 0.36) }, 15, 34, 30, site, { floors: 1 });
    return job;
  };
  const crews = WORKS.crews.map(({ work, jobs }) => ({ work, jobs: jobs.map(jobOf) }));
  for (const [deg, radius] of WORKS.floods) { const point = at(deg, radius); addDecor(context, 'floodmast', point.x, point.y, NORTH + degrees(deg)); }
  for (const [offsetX, offsetY, rot] of WORKS.depot) context.fixed.add(commitObstacle(
    context,
    makeObstacle(context, 'truck', { x: positionX + offsetX, y: positionY + offsetY, rot, style: 'cargo', group: context.groupSeq++ })
  ));
  for (const [offsetX, offsetY] of WORKS.shelters) context.fixed.add(commitObstacle(
    context,
    makeObstacle(context, 'bunker', { x: positionX + offsetX, y: positionY + offsetY, rot: NORTH, hw: 26, hh: 40, style: 'concrete', group: context.groupSeq++ })
  ));
  context.anchors.works = {
    ring: { x: mx, y: my, r: ring.r }, crews, core, exits: WORKS.exits.map(([offsetX, offsetY]) => [positionX + offsetX, positionY + offsetY]),
    heads: WORKS.heads.at.map((deg) => { const point = at(deg, WORKS.heads.r); return [point.x, point.y]; }), posts: WORKS.posts.at.map((deg) => at(deg, WORKS.posts.r)),
  };
}

function pave1(context: Context, index: number, surface: string) {
  context.surface[index] = SURFACE_ID[surface];
}
