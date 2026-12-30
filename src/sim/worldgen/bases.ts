import type { Point } from '../../core/math.ts';
import type { Context } from './types.ts';
// Ground for the swarm's bases: clear, level circles far from the start and from everything a night is about, spread over
// different sides of the arena, in open country (in a city: a levelled block). What stands on them is the sim's.
import { BASE_SITES } from '../../config/world/worldgen.ts';
import { BASES } from '../../config/combat/swarm.ts';
import { TAU } from '../../core/math.ts';
import { MASK, anchorCircles, baseGround, keepClear, outside } from './context.ts';
import { polyDist } from './grid.ts';
import { forestDensity } from './nature.ts';
import { clutch } from './hive.ts';
import { findSpot } from './plan.ts';
import { pave } from './surface.ts';
import { place, strew } from './place.ts';

/** Circles [x, y, r] a base centre keeps out of, before easing. */
function baseAvoid(context: Context) {
  const { apart, fromBoss } = BASE_SITES;
  return anchorCircles(context.anchors, { player: apart, structures: apart, nests: apart, bases: apart, bossSpawn: fromBoss });
}

/** Can a base with radius R stand at (x, y)? Things already planned there always count; the distances shrink by `ease` on crowded maps. */
function baseFree(context: Context, positionX: number, positionY: number, radius: number, avoid: number[][], ease: number) {
  const anchors = context.anchors;
  if (avoid.some(([ax, ay, radius]) => Math.hypot(positionX - ax, positionY - ay) < radius * ease)) return false;
  if (anchors.road && polyDist(anchors.road.pts, positionX, positionY) < BASE_SITES.fromRoad * ease) return false;
  if (context.sites.some((settlement) => settlement.type !== 'city' && Math.hypot(positionX - settlement.x, positionY - settlement.y) < settlement.r + radius + BASE_SITES.gap * ease)) return false;
  if (context.legs.some((leg) => leg.straight && polyDist(leg.way, positionX, positionY) < radius)) return false;
  if (context.rivers.some((rv) => polyDist(rv.pts, positionX, positionY) < rv.half + radius + BASE_SITES.fromWater)) return false;
  return true;
}

/** How good a place is: far from the other bases as seen from the start, and open ground rather than woods. */
function baseScore(context: Context, positionX: number, positionY: number) {
  const [px, py] = context.anchors.player, side = Math.atan2(positionY - py, positionX - px);
  const spread = context.anchors.bases.reduce((middle, [bx, by]) => {
    const turn = Math.abs(Math.atan2(by - py, bx - px) - side);
    return Math.min(middle, turn, TAU - turn);
  }, Math.PI);
  return spread * BASE_SITES.spread - forestDensity(context, positionX, positionY) + context.rng.next() * BASE_SITES.chance;
}

/** Choose sites for the recipe's bases, a list of sizes, beside those it has set itself (ctx.anchors.bases), and keep their circles clear. */
export function* planBases(context: Context) {
  const at = context.anchors.bases;
  for (const { x: positionX, y: positionY, r: radius } of baseGround(context.anchors)) keepClear(context, positionX, positionY, radius + context.grid.cell);
  for (const size of context.recipe.bases ?? []) {
    yield;
    const avoid = baseAvoid(context), { r: radius } = BASES.sizes[size];
    let spot = null;
    for (const ease of BASE_SITES.ease) {
      spot ??= findSpot(context, radius + BASE_SITES.edge, (positionX, positionY) => baseFree(context, positionX, positionY, radius, avoid, ease), {
        tries: BASE_SITES.tries, score: (positionX: number, positionY: number) => baseScore(context, positionX, positionY),
      });
    }
    if (!spot) continue;
    const [positionX, positionY] = spot.map(Math.round);
    at.push([positionX, positionY, size]);
    keepClear(context, positionX, positionY, radius + context.grid.cell);
  }
}

/** Torn ground on the base sites and what the machines dragged there around the rim, or have laid there on their own land (after everything else has been laid out). */
export function dressBases(context: Context) {
  const rng = context.rng, grounds = baseGround(context.anchors), home = context.biomeId === 'hive';
  const litter = home ? ['husk', 'egg', 'resin', 'root'] : ['debris', 'rubble', 'tire', 'skeleton'];
  const inBase = (point: Point) => grounds.some((end) => Math.hypot(point.x - end.x, point.y - end.y) < end.r);
  context.decor = context.decor.filter((decor) => !inBase(decor));
  for (const { x: positionX, y: positionY, r: radius } of grounds) {
    pave(context, positionX, positionY, 0, 0, 0, radius * BASE_SITES.torn[0], BASE_SITES.ground[context.biomeId as keyof typeof BASE_SITES.ground] ?? BASE_SITES.ground.default, MASK.PAVED);
    for (let slot = 0; slot < BASE_SITES.scars; slot++) {
      const angle = (slot / BASE_SITES.scars) * TAU + rng.range(-0.3, 0.3), distance = radius * rng.range(...BASE_SITES.torn);
      pave(context, positionX + Math.cos(angle) * distance, positionY + Math.sin(angle) * distance, 0, 0, 0, rng.range(...BASE_SITES.scarR), rng.pick(['ash', 'dirt', 'gravel']));
      strew(context, litter, 2, positionX + Math.cos(angle) * distance, positionY + Math.sin(angle) * distance, 60, 60);
    }
    for (let slot = 0; slot < BASE_SITES.wrecks; slot++) {
      const angle = rng.next() * TAU, distance = radius + rng.range(...BASE_SITES.wreckOff), wx = positionX + Math.cos(angle) * distance, wy = positionY + Math.sin(angle) * distance;
      if (home) clutch(context, wx, wy);
      else if (outside(context, wx, wy) === 0) {
        place(context, 'wreck', { x: wx, y: wy, rot: rng.next() * TAU, hw: rng.range(26, 50), hh: rng.range(14, 24), height: rng.range(20, 44) });
      }
    }
  }
}
