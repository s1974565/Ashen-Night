import type { EnemyDef, Enemy, World } from '../types.ts';
// Scutes: plates of chitin that stand all around a nest (ENEMIES[type].scutes {n, hp, armor}). Each covers a slice of it. While one stands, whatever comes from its side
// meets it and nothing else; where one has come off the body lies open. A blast works on all that face it, and gets at the body by the share of them that is gone.
// e.scutes: [hp left], the first one's slice begins at e.facing. Events: scuteOff {id, enemy, i, x, y, left (that still stand), of}.
import { ARMOR, ENEMIES } from '../../config/index.ts';
import { TAU } from '../../core/math.ts';
import { penetration } from './armor.ts';

const { beside: BESIDE, above: ABOVE } = ARMOR.scutes;

export const growScutes = ({ scutes }: EnemyDef, toughness: number) => (scutes ? Array.from({ length: scutes.n }, () => scutes.hp * toughness) : null);

/** The direction the middle of scute i faces. */
export const scuteAngle = (enemy: Enemy, index: number) => enemy.facing + ((index + 0.5) / enemy.scutes!.length) * TAU;
export const scutesLeft = (enemy: Enemy) => enemy.scutes!.reduce((count, hp) => count + (hp > 0 ? 1 : 0), 0);

/** The scute that stands between e and something at the offset (dx, dy) from its middle, or -1 where it has come off. */
export function scuteToward(enemy: Enemy, dx: number, dy: number) {
  const count = enemy.scutes!.length, turn = (Math.atan2(dy, dx) - enemy.facing) / TAU, index = Math.floor((turn - Math.floor(turn)) * count) % count;
  return enemy.scutes![index] > 0 ? index : -1;
}

function wear(world: World, enemy: Enemy, index: number, amount: number) {
  const scutes = enemy.scutes!;
  if (!(scutes[index] > 0) || !(amount > 0)) return;
  scutes[index] = Math.max(0, scutes[index] - amount);
  if (scutes[index] > 0) return;
  const angle = scuteAngle(enemy, index), { radius } = ENEMIES[enemy.type];
  world.events.emit(
    'scuteOff',
    { id: enemy.id, enemy: enemy.type, i: index, x: enemy.x + Math.cos(angle) * radius, y: enemy.y + Math.sin(angle) * radius, left: scutesLeft(enemy), of: scutes.length }
  );
}

/** A round or a rocket (splash) of level `ap` meets scute i. Returns the share of its damage that counted. */
export function hitScute(world: World, enemy: Enemy, index: number, ap: number, damage: number, splash = false) {
  const share = enemy.screened || enemy.sheltered ? 0 : penetration(ap, ENEMIES[enemy.type].scutes!.armor), count = enemy.scutes!.length;
  wear(world, enemy, index, damage * share);
  if (splash) for (const adjacent of [index + 1, index + count - 1]) wear(world, enemy, adjacent % count, damage * share * BESIDE);
  return share;
}

/** A blast of level `ap` that pushes along (kx, ky), 0 right on top. Returns the share of it that gets at the body. */
export function blowScutes(world: World, enemy: Enemy, ap: number, damage: number, kx = 0, ky = 0) {
  const share = enemy.screened || enemy.sheltered ? 0 : penetration(ap, ENEMIES[enemy.type].scutes!.armor), top = !kx && !ky;
  let open = 0, all = 0;
  for (let index = 0; index < enemy.scutes!.length; index++) {
    const angle = scuteAngle(enemy, index), faces = top ? ABOVE : Math.max(0, -Math.cos(angle) * kx - Math.sin(angle) * ky);
    all += faces;
    if (enemy.scutes![index] > 0) wear(world, enemy, index, damage * share * faces);
    else open += faces;
  }
  return all ? open / all : 0;
}
