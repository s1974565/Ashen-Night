// The guns of the two ships that come: shells that roll over the thickest of the enemy without a pause, wave after wave, and their rail guns, which fire volleys at the giants, the greatest first.
// world.fleet.wave: {points [{x, y, at (s from its first), ship}], t, n (fired)}. Events: fleetWave {x, y (middle of the front where it begins), dirX, dirY, length, width, roll (s)},
// fleetSalvo {ship, x, y, kind 'shell' | 'rail', delay, lift} for every round that leaves a gun.
import { ARMADA, ENEMIES, SHIP, STRIKES, STRIKE_RULES } from '../../config/index.js';
import { dist2 } from '../../core/math.js';
import { explode } from '../combat.js';
import { fallsOn, hullTop } from '../hull.js';
import { isOurs, placeIn } from './bands.js';
import { moveFocus } from './focus.js';

const { rail: { every: EVERY, reach: REACH, might: MIGHT, rush: RUSH }, shells: SHELLS, focus: { wide: WIDE, deep: DEEP } } = ARMADA, { flight: FLIGHT } = SHIP.falls.shell, { railgun: RAIL } = STRIKES;

/**
 * Where and when the shells of a wave land: a ragged front that rolls northward over the field they are laid on (focus.js), one shell to every square, a different place in it each time, in the
 * order in which they land. Where a giant walks in a square the shell of that square is meant for it.
 */
function planWave({ rng }, focus) {
  const { apart, roll, ragged } = SHELLS, across = Math.ceil(WIDE / apart), down = Math.ceil(DEEP / apart), points = [];
  for (let i = 0; i < across * down; i++) {
    const u = (Math.floor(i / across) + rng.next()) / down, x = focus.x + (((i % across) + rng.next()) / across - 0.5) * WIDE;
    points.push({ x, y: focus.y + (0.5 - u) * DEEP, at: (u * (1 - ragged) + rng.next() * ragged) * roll, ship: rng.int(1, ARMADA.ships) });
  }
  return points.sort((a, b) => a.at - b.at);
}

/** Where the giant will be that walks within the square of a shell as it lands, the nearest to where that would fall, if one does. */
function giantNear({ bigEnemies }, { x, y }) {
  let best, near = Infinity;
  for (const e of bigEnemies) {
    if (e.dead || !ENEMIES[e.type].boss) continue;
    const at = placeIn(e, FLIGHT), d = dist2(at.x, at.y, x, y);
    if (d < near && Math.max(Math.abs(at.x - x), Math.abs(at.y - y)) < SHELLS.apart / 2) { best = at; near = d; }
  }
  return best;
}

/** As one wave has gone out the next begins. */
export function rollOn(world, fleet, dt) {
  if (fleet.call.t < SHELLS.first) return;
  if (!fleet.wave || fleet.wave.t >= SHELLS.roll) {
    moveFocus(world, fleet);
    const { focus } = fleet;
    fleet.wave = { points: planWave(world, focus), t: (fleet.wave?.t ?? SHELLS.roll) - SHELLS.roll, n: 0 };
    world.events.emit('fleetWave', { x: focus.x, y: focus.y + DEEP / 2, dirX: 0, dirY: -1, length: DEEP, width: WIDE, roll: SHELLS.roll });
  }
  const s = fleet.wave;
  s.t += dt;
  for (; s.n < s.points.length && s.points[s.n].at <= s.t; s.n++) {
    const { ship, ...point } = s.points[s.n], { x, y } = giantNear(world, point) ?? point;
    if (isOurs(world, x, y, FLIGHT)) continue;
    fleet.rounds.push({ x, y, t: FLIGHT, kind: 'shell' });
    world.events.emit('fleetSalvo', { ship, x, y, kind: 'shell', delay: FLIGHT, lift: fallsOn(world, x, y) });
  }
}

export function landShell(world, x, y, lift) {
  const { splash, damage, ap, blast, apBlast, fall, friendlyFrac } = SHELLS;
  explode(world, x, y, splash, damage, { ap, blast, apBlast, friendly: true, friendlyFrac, spares: true, fall, knock: STRIKE_RULES.salvoKnock, source: 'fleet', lift });
}

/** Does e stand right before the player, or the town? */
const isNear = ({ player: p, map: { plateau } }, e) => dist2(e.x, e.y, p.x, p.y) < RUSH.near ** 2 || (!!plateau && dist2(e.x, e.y, plateau.x, plateau.y) < RUSH.near ** 2);
/** Is there a giant so near? */
const isRushed = (world) => world.bigEnemies.some((e) => !e.dead && ENEMIES[e.type].boss && isNear(world, e));

/**
 * What the rail gun of a ship goes for. While giants are near (rushed), the nearest of these to the player, unless the other ship is at it and there is another. Otherwise the greatest giant there is, the nearest of
 * these; the second ship at the greatest that one volley brings down, if there is one. Without a giant the greatest machine.
 */
function pickPrey(world, ship, rushed, taken) {
  const p = world.player, far = (e) => dist2(e.x, e.y, p.x, p.y), falls = (e) => (ship > 1 && e.hp <= RAIL.shots * RAIL.damage * MIGHT ? 1 : 0);
  const rank = rushed ? (e, o) => (o === taken) - (e === taken) : (e, o) => ENEMIES[e.type].boss - ENEMIES[o.type].boss || falls(e) - falls(o) || ENEMIES[e.type].hp - ENEMIES[o.type].hp;
  let best = null;
  for (const e of world.bigEnemies) {
    if (e.dead || e.sheltered || e.screened || !world.inArena(e.x, e.y, REACH) || (rushed && !(ENEMIES[e.type].boss && isNear(world, e)))) continue;
    if (!best || (rank(e, best) || far(best) - far(e)) > 0) best = e;
  }
  return best;
}

/** Shot after shot, then a pause, each ship by its own clock; whoever falls to the first ones leaves the rest to the next. */
export function fireRails(world, { rails }, dt) {
  const rushed = isRushed(world), every = rushed ? RUSH.every : EVERY;
  for (const gun of rails) {
    gun.t = Math.min(gun.t - dt, every);
    if (gun.t > 0) continue;
    if (!gun.fired || gun.prey.dead) gun.prey = pickPrey(world, gun.ship, rushed, rails.find((o) => o !== gun)?.prey);
    if (!gun.prey) { Object.assign(gun, { t: 0, fired: 0 }); continue; }
    gun.fired = (gun.fired + 1) % RAIL.shots;
    gun.t += gun.fired ? RAIL.gap : every - (RAIL.shots - 1) * RAIL.gap;
    const { x, y } = gun.prey, lift = hullTop(world, x, y), { radius, damage, ap, blast, apBlast, fall, size } = RAIL;
    world.events.emit('fleetSalvo', { ship: gun.ship, x, y, kind: 'rail', delay: 0, lift });
    explode(world, x, y, radius, damage * MIGHT, { ap, blast: blast * MIGHT, apBlast, fall, size, friendly: true, noSelf: true, spares: true, knock: STRIKE_RULES.railKnock, source: 'fleetRail', wear: 1, lift });
  }
}
