import type { StrikeByKind } from '../../config/index.ts';
import type { Position, StrikeDef, Enemy, GunTarget, World } from '../types.ts';
import type { Point } from '../../core/math.ts';
// What a strike that aims for itself goes for (`seek` in STRIKES: the rail gun, the lance): the machine with the most hull near its beacon, or a shield, but only what a beam from where the ship hangs gets at.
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

/** The giant with the most hull within the `seek` of `def` around (x, y) that nothing covers, or any machine of the kinds with `least` hp or more, or a shield that has more; one that furnaces still feed only where there is nothing else. from: where the ship is by then; null: whatever the roof bars. Null: none. */
export function preyOf(world: World, { x: worldX, y: worldY }: Point, def: SeekingStrike, from?: Position | null): GunTarget | null {
  let best: Enemy | null = null;
  const giant = (enemy: Enemy) => !!ENEMIES[enemy.type].strides, isBetter = (enemy: Enemy) => !best || giant(enemy) > giant(best) || (giant(enemy) === giant(best) && enemy.hp > best.hp);
  forEnemiesIn(world, worldX, worldY, def.seek, (enemy) => {
    if (!isBetter(enemy) || (def.least !== undefined && ENEMIES[enemy.type].hp < def.least)) return;
    if (!covered(world, enemy, from)) best = enemy;
  });
  if (best && giant(best)) return best;
  const shield = shieldMark(world, worldX, worldY, def.seek, { asleep: true, lit: !best, open: (sx: number, sy: number) => from === null || !barredTo(world, sx, sy, from) });
  return stronger(shield, best);
}

const stronger = (shield: GunTarget | undefined, enemy: Enemy | null) => shield && shield.hp > (enemy?.hp ?? 0) ? shield : enemy;
