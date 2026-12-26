// Ground for the swarm's bases: clear, level circles far from the start and from everything a night is about, spread over
// different sides of the arena, in open country (in a city: a levelled block). What stands on them is the sim's.
import { BASE_SITES } from '../../config/worldgen.js';
import { BASES } from '../../config/swarm.js';
import { segDist, TAU } from '../../core/math.js';
import { M, anchorCircles, baseGround, keepClear, outside } from './context.js';
import { polyDist } from './grid.js';
import { forestDensity } from './nature.js';
import { clutch } from './hive.js';
import { findSpot } from './plan.js';
import { pave } from './surface.js';
import { place, strew } from './place.js';

/** Circles [x, y, r] a base centre keeps out of, before easing. */
function baseAvoid(ctx) {
  const { apart, fromBoss } = BASE_SITES;
  return anchorCircles(ctx.anchors, { player: apart, structures: apart, nests: apart, bases: apart, bossSpawn: fromBoss });
}

/** Can a base with radius R stand at (x, y)? Things already planned there always count; the distances shrink by `ease` on crowded maps. */
function baseFree(ctx, x, y, R, avoid, ease) {
  const B = BASE_SITES, a = ctx.anchors, sp = ctx.recipe.special ?? {};
  if (avoid.some(([ax, ay, r]) => Math.hypot(x - ax, y - ay) < r * ease)) return false;
  if (a.road && segDist(x, y, a.road.x0, a.road.y, a.road.x1, a.road.y) < B.fromRoad * ease) return false;
  if (ctx.sites.some((s) => s.type !== 'city' && Math.hypot(x - s.x, y - s.y) < s.r + R + B.gap * ease)) return false;
  if (ctx.legs.some((leg) => leg.straight && polyDist(leg.way, x, y) < R)) return false;
  if (ctx.rivers.some((rv) => polyDist(rv.pts, x, y) < rv.half + R + B.fromWater)) return false;
  return !sp.canyon?.ridges.some((ridge) => polyDist(ridge.map(([u, v]) => [u * ctx.w, v * ctx.h]), x, y) < R + sp.canyon.cliffR[1] * 1.3);
}

/** How good a place is: far from the other bases as seen from the start, and open ground rather than woods. */
function baseScore(ctx, x, y) {
  const [px, py] = ctx.anchors.player, side = Math.atan2(y - py, x - px);
  const spread = ctx.anchors.bases.reduce((m, [bx, by]) => {
    const turn = Math.abs(Math.atan2(by - py, bx - px) - side);
    return Math.min(m, turn, TAU - turn);
  }, Math.PI);
  return spread * BASE_SITES.spread - forestDensity(ctx, x, y) + ctx.rng.next() * BASE_SITES.chance;
}

/** Choose sites for the recipe's bases, a list of sizes, beside those it has set itself (ctx.anchors.bases), and keep their circles clear. */
export function* planBases(ctx) {
  const at = ctx.anchors.bases;
  for (const { x, y, r } of baseGround(ctx.anchors)) keepClear(ctx, x, y, r + ctx.grid.cell);
  for (const size of ctx.recipe.bases ?? []) {
    yield;
    const avoid = baseAvoid(ctx), { r } = BASES.sizes[size];
    let spot = null;
    for (const ease of BASE_SITES.ease) {
      spot ??= findSpot(ctx, r + BASE_SITES.edge, (x, y) => baseFree(ctx, x, y, r, avoid, ease), {
        tries: BASE_SITES.tries, score: (x, y) => baseScore(ctx, x, y),
      });
    }
    if (!spot) continue;
    const [x, y] = spot.map(Math.round);
    at.push([x, y, size]);
    keepClear(ctx, x, y, r + ctx.grid.cell);
  }
}

/** Torn ground on the base sites and what the machines dragged there around the rim, or have laid there on their own land (after everything else has been laid out). */
export function dressBases(ctx) {
  const rng = ctx.rng, B = BASE_SITES, grounds = baseGround(ctx.anchors), home = ctx.biomeId === 'hive';
  const litter = home ? ['husk', 'egg', 'resin', 'root'] : ['debris', 'rubble', 'tire', 'skeleton'];
  const inBase = (d) => grounds.some((b) => Math.hypot(d.x - b.x, d.y - b.y) < b.r);
  ctx.decor = ctx.decor.filter((d) => !inBase(d));
  for (const { x, y, r: R } of grounds) {
    pave(ctx, x, y, 0, 0, 0, R * B.torn[0], B.ground[ctx.biomeId] ?? B.ground.default, M.PAVED);
    for (let k = 0; k < B.scars; k++) {
      const a = (k / B.scars) * TAU + rng.range(-0.3, 0.3), d = R * rng.range(...B.torn);
      pave(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, 0, 0, 0, rng.range(...B.scarR), rng.pick(['ash', 'dirt', 'gravel']));
      strew(ctx, litter, 2, x + Math.cos(a) * d, y + Math.sin(a) * d, 60, 60);
    }
    for (let k = 0; k < B.wrecks; k++) {
      const a = rng.next() * TAU, d = R + rng.range(...B.wreckOff), wx = x + Math.cos(a) * d, wy = y + Math.sin(a) * d;
      if (home) clutch(ctx, wx, wy);
      else if (outside(ctx, wx, wy) === 0) {
        place(ctx, 'wreck', { x: wx, y: wy, rot: rng.next() * TAU, hw: rng.range(26, 50), hh: rng.range(14, 24), height: rng.range(20, 44) });
      }
    }
  }
}
