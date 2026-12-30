// The guns of a ship at work (등대, or another of its kind): which turret fires at what, how they turn there, and the barrel every shell leaves.
// What it says of them goes to the ship's model through env.ship.guns or env.fleet.ships[i].guns (render/sky/ship.ts): lay: [{yaw, down}] of the
// turrets and last the rail gun, kick: 1 → 0 after a shot, of each barrel in the same order.
import type { RenderEnv, Position } from '../types.ts';
import type { Pose as Ship } from '../../core/flight/ship.ts';
import type { Motion } from '../../core/curve.ts';
import { SHIP } from '../../config/index.ts';
import { aboard, layGun, muzzleOf, onWay } from '../../core/flight/ship.ts';
import { angleDiff, clamp } from '../../core/math.ts';
import { drain } from './util.ts';

interface Aim extends Position { due: number; leaves?: number }
interface Order extends Aim { leaves: number; lands: number }
interface Salvo extends Aim { busy: boolean; seen: boolean; shots: number; from: Position[] }
type Leave = (order: Order, from: Position, side: number) => void;

export type ShipDesign = typeof SHIP | (typeof import('../../config/index.ts').FLEET.ships)[number];

export type GunDeck = ReturnType<typeof createGunDeck>;

const KICK = 0.45; // s until a barrel is back in place
const LATEST = 0.25; // s a gun has to turn to another target in the middle of a salvo
const READY = 0.12; // s a turret has to turn to a round that is to leave at once
const PACE = 0.09; // s between two rounds of a turret at least
const SOFT = 0.12; // radians before the end at which a turning gun slows down

export const restingGuns = ({ guns }: ShipDesign = SHIP) => ({
  lay: [...guns.mounts.map(() => guns.rest), guns.rail.rest].map(([yaw, down]) => ({ yaw, down })), kick: new Float32Array(guns.mounts.length * 2 + 1),
});

const from = {} as Position, start = {} as Motion, want = {} as { yaw: number; down: number }; // scratch

/** guns: how those of the ship lie (restingGuns), written here; design: SHIP or one of FLEET.ships. */
export function createGunDeck(guns: RenderEnv['ship']['guns'], design: ShipDesign = SHIP) {
  const { guns: weapons } = design, TURRETS = weapons.mounts.length, RAIL = TURRETS;
  const orders: Order[][] = weapons.mounts.map(() => []); // what each turret has yet to fire (order)
  const salvos = new Map<unknown, Salvo>(); // key -> {x, y, z, due, busy, seen (in this frame), shots, from: the muzzle of shell n, kept while it falls}
  const rail = { x: 0, y: 0, z: 0, due: 0, seen: false }, railEnd = { x: 0, y: 0, z: 0 };
  let ship: Ship, aim: Aim | null = null, railAim: Aim | null = null, firing: Salvo[] = [], now = 0, last = 0;

  /** Turns gun i toward the start of the way to a place, in time for its next shot. */
  function turn(index: number, mount: readonly number[], to: Aim | null, dt: number) {
    const lay = guns.lay[index];
    if (to) {
      onWay('shell', aboard(ship, mount, from), to.x, to.y, to.z, 0, start);
      start.x += start.dx; start.y += start.dy; start.z += start.dz;
      layGun(ship, mount, start, want);
    } else { [want.yaw, want.down] = index === RAIL ? weapons.rail.rest : weapons.rest; }
    const off = Math.max(Math.abs(angleDiff(lay.yaw, want.yaw)), Math.abs(want.down - lay.down));
    if (off < 1e-5) return;
    const usual = weapons.slew * clamp(off / SOFT, 0.1, 1), rate = to ? Math.max(usual, off / Math.max(to.due, to.leaves ? dt : LATEST)) : usual * 0.4;
    const gain = Math.min(1, (rate * dt) / off);
    lay.yaw += angleDiff(lay.yaw, want.yaw) * gain;
    lay.down += (want.down - lay.down) * gain;
  }

  /** The turrets of a salvo: all of them, or its share while there are others. */
  const turretsOf = (salvo: Salvo) => {
    const length = firing.length, index = Math.max(0, firing.indexOf(salvo));
    return length > TURRETS ? [index % TURRETS] : Array.from({ length: TURRETS }, (_, turret) => turret).filter((turret) => turret % Math.max(1, length) === index);
  };

  const muzzle = (turret: number, side: number, out: Partial<Position>) => muzzleOf(ship, weapons.mounts[turret], weapons.length, side * weapons.apart, guns.lay[turret], out);

  return {
    /** Before anything else in a frame: turns the guns to what the last one asked for. */
    begin(theShip: Ship, dt: number, time = 0) {
      if (ship !== theShip || time < now) { // another battle
        salvos.clear();
        for (const list of orders) list.length = 0;
        Object.assign(guns, restingGuns(design));
      }
      ship = theShip;
      now = time;
      for (const [key, salvo] of salvos) if (!salvo.seen) salvos.delete(key);
      firing = [...salvos.values()].filter((salvo) => salvo.busy);
      for (let step = 0; step < TURRETS; step++) {
        const [next] = orders[step], to = next ?? firing.find((salvo) => turretsOf(salvo).includes(step)) ?? aim;
        if (next) next.due = Math.max(0, next.leaves - now);
        turn(step, weapons.mounts[step], to, dt);
      }
      turn(RAIL, weapons.rail.mount, rail.seen ? rail : railAim, dt);
      muzzleOf(ship, weapons.rail.mount, weapons.rail.length, 0, guns.lay[RAIL], railEnd);
      for (let index = 0; index < guns.kick.length; index++) guns.kick[index] = Math.max(0, guns.kick[index] - dt / KICK);
      for (const salvo of firing) salvo.seen = false;
      rail.seen = false;
      aim = railAim = null;
    },
    /** The guns are wanted at a place, though nothing has been called yet. */
    expect(posX: number, posY: number, posZ: number) { aim = { x: posX, y: posY, z: posZ, due: Infinity }; },
    expectRail(posX: number, posY: number, posZ: number) { railAim = { x: posX, y: posY, z: posZ, due: Infinity }; },
    /** A single shot at (x, y, z), to be there at world time `lands`: the next turret in turn fires both its barrels as soon as it has turned there. */
    order(posX: number, posY: number, posZ: number, lands: number) {
      const turret = (last = (last + 1) % TURRETS), before = orders[turret].at(-1)?.leaves ?? -Infinity;
      orders[turret].push({ x: posX, y: posY, z: posZ, lands, leaves: Math.max(now + READY, before + PACE), due: READY });
    },
    /** Calls fn(order, from: the muzzle, side: -1 or 1) for the shells that leave now. */
    leaving(fn: Leave) {
      for (let step = 0; step < TURRETS; step++) {
        drain(orders[step], (order) => order.leaves <= now, (order) => {
          guns.kick[step * 2] = guns.kick[step * 2 + 1] = 1;
          if (order.lands > now) for (let side = -1; side <= 1; side += 2) fn(order, muzzle(step, side, {}), side);
        });
      }
    },
    /** A salvo, known by any object of its own, fires at (x, y, z), first in `due` s; busy: it has shells left to fire. */
    fire(key: unknown, posX: number, posY: number, posZ: number, due: number, busy: boolean) {
      const salvo = salvos.get(key);
      if (salvo) Object.assign(salvo, { x: posX, y: posY, z: posZ, due, busy, seen: true });
      else salvos.set(key, { shots: 0, from: [], x: posX, y: posY, z: posZ, due, busy, seen: true });
    },
    /** The rail gun fires at (x, y, z) in `due` s. */
    fireRail(posX: number, posY: number, posZ: number, due: number) { Object.assign(rail, { x: posX, y: posY, z: posZ, due, seen: true }); },
    /** Where shell n of a salvo left its barrel; the first time this is asked, it fires. */
    shot(key: unknown, index: number) {
      const salvo = salvos.get(key)!;
      if (salvo.from[index]) return salvo.from[index];
      const turrets = turretsOf(salvo), shot = salvo.shots++, turret = turrets[shot % turrets.length], right = Math.floor(shot / turrets.length) % 2;
      guns.kick[turret * 2 + right] = 1;
      return (salvo.from[index] = muzzle(turret, right ? 1 : -1, {}));
    },
    /** Turns the rail gun to (x, y, z) at once; it has been following something near (expectRail). */
    layRail(posX: number, posY: number, posZ: number) {
      turn(RAIL, weapons.rail.mount, { x: posX, y: posY, z: posZ, due: 0, leaves: 1 }, 1);
      muzzleOf(ship, weapons.rail.mount, weapons.rail.length, 0, guns.lay[RAIL], railEnd);
    },
    railShot() { guns.kick[TURRETS * 2] = 1; },
    railEnd,
    /** A muzzle of the turrets, now. */
    muzzle: () => muzzle(TURRETS >> 1, 1, from),
  };
}
