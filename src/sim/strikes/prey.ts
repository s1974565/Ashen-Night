import type { StrikeByKind } from '../../config/index.ts';
import type { Position, StrikeDef, Enemy, GunTarget, World } from '../types.ts';
import type { Point } from '../../core/math.ts';
import { ENEMIES, EXPLOSION, STRIKE_RULES } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { barredTo } from '../reach.ts';
import { shieldMark } from '../shields.ts';

/** Calls fn(e) for each living enemy whose body overlaps the circle. */
export function forEnemiesIn(world: World, worldX: number, worldY: number, radius: number, fn: (enemy: Enemy) => void) {
  world.forEnemiesNear(worldX, worldY, radius + STRIKE_RULES.fieldReach, (enemy) => {
    if (enemy.dead) return;
    const rr = radius + ENEMIES[enemy.type].radius * EXPLOSION.body;
    if (dist2(enemy.x, enemy.y, worldX, worldY) <= rr * rr) fn(enemy);
  });
}

/** Out of reach of a beam from there: under a base's shield or behind the roof, or behind the screen of its furnaces. */
export const covered = (world: World, enemy: GunTarget, from?: Position | null) => enemy.screened || enemy.sheltered || (from !== null && barredTo(world, enemy.x, enemy.y, from));

/** The same prey, unless it has fallen or a beam from there does not get at it any more. */
export const stillPrey = (world: World, prey: GunTarget | null | undefined, from?: Position) => (prey && !prey.dead && !barredTo(world, prey.x, prey.y, from) ? prey : null);

export type SeekingStrike = StrikeByKind['rail' | 'lance'];
export const seeksPrey = (def: StrikeDef): def is SeekingStrike => !!def.seek;

const giant = (enemy: Enemy) => !!ENEMIES[enemy.type].strides;

/** The first shot searches around the beacon. A moving lance can pursue targets across the map. */
export function lanceTarget(world: World, at: Point, from: Position | null = world.ship, radius = Infinity): GunTarget | null {
  let best: Enemy | null = null, nearest = Infinity, hasGiant = false;
  const consider = (enemy: Enemy) => {
    if (enemy.dead) return;
    const big = giant(enemy);
    if (hasGiant && !big) return;
    const distance = dist2(at.x, at.y, enemy.x, enemy.y);
    if (big === hasGiant && distance >= nearest) return;
    if (covered(world, enemy, from)) return;
    best = enemy;
    hasGiant = big;
    nearest = distance;
  };
  if (radius === Infinity) {
    for (const enemy of world.enemies) consider(enemy);
  } else forEnemiesIn(world, at.x, at.y, radius, consider);
  return best ?? shieldMark(world, at.x, at.y, radius, {
    asleep: true, lit: true, open: (x, y) => from === null || !barredTo(world, x, y, from)
  }) ?? null;
}

export function preyOf(world: World, { x: worldX, y: worldY }: Point, def: SeekingStrike, from?: Position | null): GunTarget | null {
  if (def.kind === 'lance') return lanceTarget(world, { x: worldX, y: worldY }, from, def.seek);
  let best: Enemy | null = null;
  const isBetter = (enemy: Enemy) => !best || giant(enemy) > giant(best) || (giant(enemy) === giant(best) && enemy.hp > best.hp);
  forEnemiesIn(world, worldX, worldY, def.seek, (enemy) => {
    if (!isBetter(enemy)) return;
    if (!covered(world, enemy, from)) best = enemy;
  });
  if (best && giant(best)) return best;
  const shield = shieldMark(world, worldX, worldY, def.seek, { asleep: true, lit: !best, open: (sx: number, sy: number) => from === null || !barredTo(world, sx, sy, from) });
  return stronger(shield, best);
}

const stronger = (shield: GunTarget | undefined, enemy: Enemy | null) => shield && shield.hp > (enemy?.hp ?? 0) ? shield : enemy;
