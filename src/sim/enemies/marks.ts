import type { Mix, Target, TargetKind, Enemy, World, Mark } from '../types.ts';
import type { Obstacle } from '../terrain.ts';
import type { Rng } from '../../core/rng.ts';
// Whom a giant's long arm is for: a great gun, a gate or another site, an ally, a wall or, now and then, the player, drawn anew for every beam, sweep and rain (ENEMY_AI.marks says how often each), among what
// stands in reach and before it. The walls of the last night are none: they are broken open already. Its feet go on after whom it goes for (senses.ts); while it fires it turns to its mark.
import { ENEMIES, ENEMY_AI as AI } from '../../config/index.ts';
import { angleDiff, dist2 } from '../../core/math.ts';
import { breakable, footOf, hasRounds } from '../sentries.ts';
import { standing } from '../sites.ts';
import { coverOn, heightAt } from '../terrain.ts';
import { heightOver } from './attacks.ts';
import { radiusOf } from './body.ts';
import { seen } from './senses.ts';

const MARKS = AI.marks, WALLS = new Set(MARKS.walls);

/** How high it reaches where it stands. */
export const topOf = (world: World, enemy: Enemy) => heightAt(world.map, enemy.x, enemy.y) + ENEMIES[enemy.type].height;

/** Everything of each kind that may be in reach. A gun it has to look up to by more than its height is none. */
const FIND = {
  player: ({ player }: World) => (player.mode === 'dropping' ? [] : [player]),
  gun: (world: World, enemy: Enemy) => { const top = topOf(world, enemy); return world.sentries.filter((sentry) => sentry.kind === 'siege' && hasRounds(sentry) && breakable(sentry) && footOf(world, sentry) < top); },
  site: ({ structures }: World) => structures.filter(standing),
  ally: ({ allies }: World) => allies.filter((ally) => !ally.dead),
  wall: ({ map }: World) => (map.anchors.refit ? [] : map.obstacles.filter((obstacle) => WALLS.has(obstacle.style!))),
};
const KINDS = Object.keys(FIND) as (keyof typeof FIND)[], AS: Record<string, TargetKind> = { gun: 'sentry' };

/** May a giant go for the player now: one that has them near or was hurt by them, and only while no other has an attack out for them (ENEMY_AI.stands, .marks). */
function isPlayerFair(world: World, enemy: Enemy) {
  const { player, time } = world;
  return time >= world.playerMarked && (time - enemy.foughtAt < AI.stands.grudge || dist2(player.x, player.y, enemy.x, enemy.y) < AI.stands.near ** 2);
}

/** An attack that is for the player has begun and is over in `lasts` s: none of the giants begins another until a while after that. */
export const claimPlayer = (world: World, lasts: number) => { world.playerMarked = world.time + lasts + MARKS.rest; };

/** Is there nothing between the mouth of e and t? */
function inSight(world: World, enemy: Enemy, target: Target, kind: TargetKind) {
  const { height, beam } = ENEMIES[enemy.type], from = [enemy.x, enemy.y, heightAt(world.map, enemy.x, enemy.y) + height * beam!.mouth], to = [
    target.x, target.y, heightAt(world.map, target.x, target.y) + heightOver(world, target, kind)
  ];
  return coverOn(world.map, from, to, { spare: radiusOf(target) + beam!.width / 2 + (kind === 'wall' ? AI.cover.wall : 0), but: target as Obstacle }) === 1;
}

/** No more than M.looks of them, any: one does not look along the line to every stone of a wall. */
const pickSome = (rng: Rng, all: Target[]) => (all.length <= MARKS.looks ? all : Array.from({ length: MARKS.looks }, () => rng.pick(all)));

/** {t, kind ('player' | 'sentry' | 'site' | 'ally' | 'wall')} between `least` and `most` away, one that is not `but` and before e, with nothing between it and the mouth of e if it takes a `straight` line; null when nobody is there. */
export function drawMark(world: World, enemy: Enemy, least: number, most: number, straight = false, but: Obstacle | null = null): Mark | null {
  const near = (target: Target) => { const d2 = dist2(target.x, target.y, enemy.x, enemy.y); return target !== but && d2 > least * least && d2 < most * most; };
  const ahead = (target: Target) => Math.abs(angleDiff(enemy.facing, Math.atan2(target.y - enemy.y, target.x - enemy.x))) < MARKS.arc;
  const found: Record<string, Target[]> = {}, open: Mix = {};
  for (const kind of KINDS) {
    const all = pickSome(world.rng, FIND[kind](world, enemy).filter((target) => near(target) && ahead(target))).filter((target) => !straight || inSight(world, enemy, target, AS[kind] ?? kind as TargetKind));
    if (all.length) found[kind] = all;
    if (all.length && kind !== 'player') open[kind] = MARKS.share[kind];
  }
  const others = Object.keys(open).length > 0;
  if (found.player && isPlayerFair(world, enemy) && (!others || world.rng.chance(MARKS.player))) return { t: found.player[0], kind: 'player' };
  if (!others) return null;
  const kind = world.rng.weighted(open);
  return { t: world.rng.pick(found[kind]), kind: AS[kind] ?? kind as TargetKind };
}

/** From now on, in this step, e sees nothing but `mark` (senses.ts seen). */
export function lookAt(world: World, enemy: Enemy, { t: target, kind }: Mark) {
  const dx = target.x - enemy.x, dy = target.y - enemy.y, distance = Math.hypot(dx, dy) || 1;
  Object.assign(seen, { t: target, kind, x: target.x, y: target.y, d: distance, ux: dx / distance, uy: dy / distance, r: radiusOf(target), up: heightOver(world, target, kind), ok: true });
}
