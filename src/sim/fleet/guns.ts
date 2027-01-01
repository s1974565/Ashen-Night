import type { Enemy, Fleet, World } from '../types.ts';
import type { Point } from '../../core/math.ts';
// The guns of the two ships that come: shells that roll over the thickest of the enemy without a pause, wave after wave, and their rail guns, which fire volleys at the giants, the greatest first.
// world.fleet.wave: {points [{x, y, at (s from its first), ship}], t, n (fired)}. Events: fleetWave {x, y (middle of the front where it begins), dirX, dirY, length, width, roll (s)},
// fleetSalvo {ship, x, y, kind 'shell' | 'rail', delay, lift} for every round that leaves a gun.
import { ARMADA, ENEMIES, SHIP, STRIKES, STRIKE_RULES } from '../../config/index.ts';
import { dist2 } from '../../core/math.ts';
import { explode } from '../combat.ts';
import { fallsOn, hullTop } from '../hull.ts';
import { isOurs, placeIn } from './bands.ts';
import { moveFocus } from './focus.ts';

const { rail: { every: EVERY, reach: REACH, might: MIGHT, rush: RUSH }, shells: SHELLS, focus: { wide: WIDE, deep: DEEP } } = ARMADA, { flight: FLIGHT } = SHIP.falls.shell, { railgun: RAIL } = STRIKES;

/**
 * Where and when the shells of a wave land: a ragged front that rolls northward over the field they are laid on (focus.ts), one shell to every square, a different place in it each time, in the
 * order in which they land. Where a giant walks in a square the shell of that square is meant for it.
 */
function planWave({ rng }: World, focus: Point) {
  const { apart, roll, ragged } = SHELLS, across = Math.ceil(WIDE / apart), down = Math.ceil(DEEP / apart), points = [];
  for (let index = 0; index < across * down; index++) {
    const progress = (Math.floor(index / across) + rng.next()) / down, worldX = focus.x + (((index % across) + rng.next()) / across - 0.5) * WIDE;
    points.push({ x: worldX, y: focus.y + (0.5 - progress) * DEEP, at: (progress * (1 - ragged) + rng.next() * ragged) * roll, ship: rng.int(1, ARMADA.ships) });
  }
  return points.sort((first, second) => first.at - second.at);
}

/** Where the giant will be that walks within the square of a shell as it lands, the nearest to where that would fall, if one does. */
function giantNear({ bigEnemies }: World, { x: worldX, y: worldY }: Point) {
  let best, near = Infinity;
  for (const enemy of bigEnemies) {
    if (enemy.dead || !ENEMIES[enemy.type].boss) continue;
    const at = placeIn(enemy, FLIGHT), distanceSquared = dist2(at.x, at.y, worldX, worldY);
    if (distanceSquared < near && Math.max(Math.abs(at.x - worldX), Math.abs(at.y - worldY)) < SHELLS.apart / 2) { best = at; near = distanceSquared; }
  }
  return best;
}

/** As one wave has gone out the next begins. */
export function rollOn(world: World, fleet: Fleet, dt: number) {
  if (fleet.call!.t < SHELLS.first) return;
  if (!fleet.wave || fleet.wave.t >= SHELLS.roll) {
    moveFocus(world, fleet);
    const focus = fleet.focus!;
    fleet.wave = { points: planWave(world, focus), t: (fleet.wave?.t ?? SHELLS.roll) - SHELLS.roll, n: 0 };
    world.events.emit('fleetWave', { x: focus.x, y: focus.y + DEEP / 2, dirX: 0, dirY: -1, length: DEEP, width: WIDE, roll: SHELLS.roll });
  }
  const wave = fleet.wave;
  wave.t += dt;
  for (; wave.n < wave.points.length && wave.points[wave.n].at <= wave.t; wave.n++) {
    const { ship, ...point } = wave.points[wave.n], { x: worldX, y: worldY } = giantNear(world, point) ?? point;
    if (isOurs(world, worldX, worldY, FLIGHT)) continue;
    const shell = { x: worldX, y: worldY, t: FLIGHT, kind: 'shell' as const };
    fleet.call!.firstShell ??= shell;
    fleet.rounds.push(shell);
    world.events.emit('fleetSalvo', { ship, x: worldX, y: worldY, kind: 'shell', delay: FLIGHT, lift: fallsOn(world, worldX, worldY) });
  }
}

export function landShell(world: World, worldX: number, worldY: number, lift: number) {
  const { splash, damage, ap, blast, apBlast, fall, friendlyFrac } = SHELLS;
  explode(world, worldX, worldY, splash, damage, { ap, blast, apBlast, friendly: true, friendlyFrac, spares: true, fall, knock: STRIKE_RULES.salvoKnock, source: 'fleet', lift });
}

/** Does e stand right before the player, or the town? */
const isNear = ({ player, map: { plateau } }: World, enemy: Enemy) => dist2(enemy.x, enemy.y, player.x, player.y) < RUSH.near ** 2 || (!!plateau && dist2(enemy.x, enemy.y, plateau.x, plateau.y) < RUSH.near ** 2);
/** Is there a giant so near? */
const isRushed = (world: World) => world.bigEnemies.some((enemy) => !enemy.dead && ENEMIES[enemy.type].boss && isNear(world, enemy));

/**
 * What the rail gun of a ship goes for. While giants are near (rushed), the nearest of these to the player, unless the other ship is at it and there is another. Otherwise the greatest giant there is, the nearest of
 * these; the second ship at the greatest that one volley brings down, if there is one. Without a giant the greatest machine.
 */
function pickPrey(world: World, ship: number, rushed: boolean, taken: Enemy | null | undefined) {
  const player = world.player, far = (enemy: Enemy) => dist2(enemy.x, enemy.y, player.x, player.y), falls = (enemy: Enemy) => (ship > 1 && enemy.hp <= RAIL.shots * RAIL.damage * MIGHT ? 1 : 0);
  const rank: (enemy: Enemy, other: Enemy) => number = rushed ? (enemy, other) => Number(other === taken) - Number(enemy === taken) : (enemy, other) => Number(ENEMIES[enemy.type].boss) - Number(ENEMIES[other.type].boss) || falls(enemy) - falls(other) || ENEMIES[enemy.type].hp - ENEMIES[other.type].hp;
  let best = null;
  for (const enemy of world.bigEnemies) {
    if (enemy.dead || enemy.sheltered || enemy.screened || !world.inArena(enemy.x, enemy.y, REACH) || (rushed && !(ENEMIES[enemy.type].boss && isNear(world, enemy)))) continue;
    if (!best || (rank(enemy, best) || far(best) - far(enemy)) > 0) best = enemy;
  }
  return best;
}

/** Shot after shot, then a pause, each ship by its own clock; whoever falls to the first ones leaves the rest to the next. */
export function fireRails(world: World, { rails }: Fleet, dt: number) {
  const rushed = isRushed(world), every = rushed ? RUSH.every : EVERY;
  for (const gun of rails) {
    gun.t = Math.min(gun.t - dt, every);
    if (gun.t > 0) continue;
    if (!gun.fired || gun.prey!.dead) gun.prey = pickPrey(world, gun.ship, rushed, rails.find((order) => order !== gun)?.prey);
    if (!gun.prey) { Object.assign(gun, { t: 0, fired: 0 }); continue; }
    gun.fired = (gun.fired + 1) % RAIL.shots;
    gun.t += gun.fired ? RAIL.gap : every - (RAIL.shots - 1) * RAIL.gap;
    const { x: worldX, y: worldY } = gun.prey, lift = hullTop(world, worldX, worldY), { radius, damage, ap, blast, apBlast, fall, size } = RAIL;
    world.events.emit('fleetSalvo', { ship: gun.ship, x: worldX, y: worldY, kind: 'rail', delay: 0, lift });
    explode(
      world, worldX, worldY, radius, damage * MIGHT,
      { ap, blast: blast * MIGHT, apBlast, fall, size, friendly: true, noSelf: true, spares: true, knock: STRIKE_RULES.railKnock, source: 'fleetRail', wear: 1, lift }
    );
  }
}
