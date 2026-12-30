// Where the guns of the settlements stand (EMPLACEMENTS): around the edge, looking out over open ground, behind a barricade of their own. They come
// after all of that and draw from their own random numbers, so everything else on a map stays where its seed put it. Leaves map.emplacements.
import { EMPLACEMENTS as E } from '../../config/emplacements.js';
import { ENEMIES } from '../../config/enemies.js';
import { TAU } from '../../core/math.js';
import { createRng } from '../../core/rng.js';
import { baseGround, inArena } from './context.js';
import { screenGun } from './hasty.js';
import { hAt, setBase } from './heightfield.js';
import { occNear } from './occupancy.js';
import { OFF_ROAD, canPlace } from './place.js';

const SALT = 0x6d1a;
const near = (list, x, y, r) => list.some((o) => Math.hypot(o.x - x, o.y - y) < r);

function level(ctx, x, y) {
  const h = [0, 1, 2, 3].map((k) => hAt(ctx, x + Math.cos(k * TAU / 4) * E.site, y + Math.sin(k * TAU / 4) * E.site));
  return Math.max(...h) - Math.min(...h) < E.slope;
}

/** How much open ground lies in front of (x, y) when it faces `a`. */
function view(ctx, x, y, a) {
  const { rays, step, reach, over } = E.view;
  let sum = 0;
  for (const ray of rays) {
    const cx = Math.cos(a + ray), cy = Math.sin(a + ray);
    for (let d = step; d <= reach; d += step) {
      if (occNear(ctx.occ, { shape: 'circle', x: x + cx * d, y: y + cy * d, r: 1 }, 0, (o) => o.blocksShots && o.height > over)) break;
      sum += step;
    }
  }
  return sum;
}

/** Would a gun at (x, y) reach the swarm's bases or the nests of the night? Those are the player's to break. */
const reaches = ({ anchors }, x, y) => [...baseGround(anchors), ...(anchors.nests ?? []).map(([ax, ay, grade = 'nest']) => ({ x: ax, y: ay, r: ENEMIES[grade].radius }))]
  .some((t) => Math.hypot(t.x - x, t.y - y) < E.gun.range + t.r);

/** The best place for the gun of sector k of n around a settlement: {x, y, aim}, or null. */
function findPlace(ctx, site, k, n) {
  const { rng } = ctx, R = site.metro ? Math.min(ctx.w, ctx.h) * E.metroR : site.r;
  let best = null, top = 0;
  for (let t = 0; t < E.tries; t++) {
    const aim = ((k + (rng.next() - 0.5) * E.sector) / n) * TAU + site.rot, d = R * rng.range(...E.ring);
    const x = site.x + Math.cos(aim) * d, y = site.y + Math.sin(aim) * d;
    if (!inArena(ctx, x, y, E.edge) || near(ctx.emplacements, x, y, E.apart) || near(ctx.caches, x, y, E.fromCache) || reaches(ctx, x, y)) continue;
    if (!level(ctx, x, y) || !canPlace(ctx, { shape: 'circle', kind: 'sandbag', x, y, r: E.site, group: 0 }, OFF_ROAD)) continue;
    const seen = view(ctx, x, y, aim);
    if (seen > top) { top = seen; best = { x, y, aim }; }
  }
  return best;
}

/** Pile up what there is before it, on the ground as it lies. */
function build(ctx, spot) {
  const from = ctx.obstacles.length;
  screenGun(ctx, spot, E.barricade, { ...OFF_ROAD, gap: 0 });
  for (const o of ctx.obstacles.slice(from)) setBase(ctx, o);
}

/** Set up the guns of every settlement (after the zones: which settlement is which is told there). */
export function* placeEmplacements(shared) {
  const ctx = { ...shared, rng: createRng(shared.seed ^ SALT) };
  for (const site of ctx.sites) {
    yield;
    if (site.def.deserted) continue;
    const n = E.count[site.def.small ? 'small' : 'main'][site.type] ?? 0;
    for (let k = 0; k < n; k++) {
      const spot = findPlace(ctx, site, k, n);
      if (!spot) continue;
      build(ctx, spot);
      ctx.emplacements.push({ ...spot, place: site.place });
    }
  }
}
