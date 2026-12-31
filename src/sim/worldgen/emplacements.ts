import type { Aim } from '../terrain.ts';
import type { Point } from '../../core/math.ts';
import type { Context, Settlement } from './types.ts';
// Where the guns of the settlements stand (EMPLACEMENTS): around the edge, looking out over open ground, behind a barricade of their own. They come
// after all of that and draw from their own random numbers, so everything else on a map stays where its seed put it. Leaves map.emplacements.
import { EMPLACEMENTS } from '../../config/missions/emplacements.ts';
import { ENEMIES } from '../../config/combat/enemies.ts';
import { TAU } from '../../core/math.ts';
import { createRng } from '../../core/rng.ts';
import { baseGround, inArena } from './context.ts';
import { screenGun } from './hasty.ts';
import { hAt, setBase } from './heightfield.ts';
import { occNear } from './occupancy.ts';
import { OFF_ROAD, canPlace } from './place.ts';

const SALT = 0x6d1a;
const near = (list: Point[], positionX: number, positionY: number, radius: number) => list.some((point) => Math.hypot(point.x - positionX, point.y - positionY) < radius);

function level(context: Context, positionX: number, positionY: number) {
  const values = [0, 1, 2, 3].map((slot) => hAt(context, positionX + Math.cos(slot * TAU / 4) * EMPLACEMENTS.site, positionY + Math.sin(slot * TAU / 4) * EMPLACEMENTS.site));
  return Math.max(...values) - Math.min(...values) < EMPLACEMENTS.slope;
}

/** How much open ground lies in front of (x, y) when it faces `a`. */
function view(context: Context, positionX: number, positionY: number, angle: number) {
  const { rays, step, reach, over } = EMPLACEMENTS.view;
  let sum = 0;
  for (const ray of rays) {
    const cx = Math.cos(angle + ray), cy = Math.sin(angle + ray);
    for (let direction = step; direction <= reach; direction += step) {
      if (occNear(context.occ, { shape: 'circle', x: positionX + cx * direction, y: positionY + cy * direction, r: 1 }, 0, (scenery) => scenery.blocksShots && scenery.height > over)) break;
      sum += step;
    }
  }
  return sum;
}

/** Would a gun at (x, y) reach the swarm's bases or the nests of the night? Those are the player's to break. */
const reaches = ({ anchors }: Context, positionX: number, positionY: number) => [
  ...baseGround(anchors),
  ...(anchors.nests ?? []).map(([ax, ay, grade = 'nest']) => ({ x: ax, y: ay, r: ENEMIES[grade].radius }))
]
  .some((target) => Math.hypot(target.x - positionX, target.y - positionY) < EMPLACEMENTS.gun.range + target.r);

/** The best place for the gun of sector k of n around a settlement: {x, y, aim}, or null. */
function findPlace(context: Context, site: Settlement, slot: number, count: number) {
  const { rng } = context, radius = site.metro ? Math.min(context.w, context.h) * EMPLACEMENTS.metroR : site.r;
  let best = null, top = 0;
  for (let step = 0; step < EMPLACEMENTS.tries; step++) {
    const aim = ((slot + (rng.next() - 0.5) * EMPLACEMENTS.sector) / count) * TAU + site.rot, distance = radius * rng.range(...EMPLACEMENTS.ring);
    const positionX = site.x + Math.cos(aim) * distance, positionY = site.y + Math.sin(aim) * distance;
    if (!inArena(context, positionX, positionY, EMPLACEMENTS.edge) || near(
      context.emplacements, positionX, positionY, EMPLACEMENTS.apart
    ) || near(context.caches, positionX, positionY, EMPLACEMENTS.fromCache) || reaches(context, positionX, positionY)) continue;
    if (!level(context, positionX, positionY) || !canPlace(context, { shape: 'circle', kind: 'sandbag', x: positionX, y: positionY, r: EMPLACEMENTS.site, group: 0 }, OFF_ROAD)) continue;
    const seen = view(context, positionX, positionY, aim);
    if (seen > top) { top = seen; best = { x: positionX, y: positionY, aim }; }
  }
  return best;
}

/** Pile up what there is before it, on the ground as it lies. */
function build(context: Context, spot: Aim) {
  const from = context.obstacles.length;
  screenGun(context, spot, EMPLACEMENTS.barricade, { ...OFF_ROAD, gap: 0 });
  for (const scenery of context.obstacles.slice(from)) setBase(context, scenery);
}

/** Set up the guns of every settlement (after the zones: which settlement is which is told there). */
export function* placeEmplacements(shared: Context) {
  const context = { ...shared, rng: createRng(shared.seed ^ SALT) };
  for (const site of context.sites) {
    yield;
    if (site.def.deserted) continue;
    const limit = (EMPLACEMENTS.count[site.def.small ? 'small' : 'main'] as Record<string, number>)[site.type] ?? 0;
    const count = site.inner ? limit - context.emplacements.length : limit;
    for (let slot = 0; slot < count; slot++) {
      const spot = findPlace(context, site, slot, count);
      if (!spot) continue;
      build(context, spot);
      context.emplacements.push({ ...spot, place: site.place });
    }
  }
}
