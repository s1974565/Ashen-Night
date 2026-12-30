import type { StrikeDef, GunShip, World } from './types.ts';
import type { Point } from '../core/math.ts';
// The places of the ship around the field (SHIP.places): where the way to a target is barred from the one it hangs at and free from another, it jumps there first
// (sim/gunnery.ts), unless what it is about ties it for too long. A strike most of which would be stopped wherever it hangs is not called at all (sim/ward.ts), nor is one that aims for itself with nothing it could hit.
import { SHIP, WARD } from '../config/index.ts';
import { swingToBear, swungTo } from '../core/flight/ship.ts';
import type { SeekingStrike } from './strikes/prey.ts';
import { preyOf, seeksPrey } from './strikes/prey.ts';
import { barredTo, finds, inPods, stoppedShare } from './reach.ts';
import { underRoof } from './roof.ts';

const { stay: STAY, gain: GAIN, better: BETTER } = SHIP.reach, { patience: PATIENCE } = SHIP.jump;

/** Has it still to be off to another place? */
export const isLeaping = (ship: GunShip): ship is GunShip & { leap: NonNullable<GunShip['leap']> } =>
  !!ship.leap && !ship.leap.done;
/** The place (index) it hangs at, or is about to jump to. */
const placeOf = (ship: GunShip) => (isLeaping(ship) ? ship.leap.to : ship.place);
/** Where what is called now comes from: the ship, or the place it is about to jump to. */
export const comesFrom = (ship: GunShip) => (isLeaping(ship) ? ship.places[ship.leap.to] : ship);

/** The time from which on it can leave for another place: once all that it has sent on its way is down. */
export const leavesAt = ({ ship, time }: World) => Math.max(time, ship.there, ...ship.orders.map((order) => order.down));
/** It cannot be anywhere else soon enough: it jumps already, or what it is about takes too long. */
const isTied = (world: World) => isLeaping(world.ship) || leavesAt(world) - world.time > PATIENCE;

/** Where it hangs, at that place, as a strike of `def` at `at` is fired: the rail gun makes it swing, and that takes it along its keel. */
function firesFrom({ ship }: World, place: number, def: StrikeDef, { x: worldX, y: worldY }: Point) {
  const here = place === placeOf(ship), home = here && !isLeaping(ship) ? ship.home : ship.places[place];
  if (def.kind !== 'rail') return here ? comesFrom(ship) : home;
  const angle = !here ? 0 : isLeaping(ship) ? ship.leap.q : ship.then?.goal ?? ship.goal;
  return swungTo(home, swingToBear({ home }, angle, worldX, worldY));
}

/** What a strike that aims for itself goes for from there: {share: 0, or 1 where it can hit nothing, not even the ground it was thrown at, prey}. */
function aimed(world: World, place: number, def: SeekingStrike, at: Point) {
  const from = firesFrom(world, place, def, at), prey = preyOf(world, at, def, from);
  return { place, prey, share: prey || !barredTo(world, at.x, at.y, from) ? 0 : 1 };
}

/** For a strike that aims for itself, the place from which it gets at the largest machine: another one only if that has BETTER times the hull of what it can hit from here, or if there is nothing here. */
function bestAim(world: World, def: SeekingStrike, at: Point) {
  const { ship } = world, now = placeOf(ship), here = aimed(world, now, def, at), most = preyOf(world, at, def, null)?.hp ?? 0;
  let best = here;
  if (here.share || most > (here.prey?.hp ?? 0) * BETTER) ship.places.forEach((_, place) => {
    if (place === now) return;
    const there = aimed(world, place, def, at);
    if (there.share < best.share || (there.share === best.share && (there.prey?.hp ?? 0) > (best.prey?.hp ?? 0) * BETTER)) best = there;
  });
  return best.place !== now && isTied(world) ? { place: now, share: here.share, later: best.share } : { place: best.place, share: best.share, later: best.share };
}

/**
 * The place of the ship that a strike is fired from, and what is stopped of it from there: {place (index), share, later (the share once it can go where it likes)}. It stays where it is unless that
 * bars a good part, another place clears it, and nothing ties the ship.
 * One that aims for itself: see bestAim.
 */
export function bestPlace(world: World, def: StrikeDef, at: Point, dirX: number, dirY: number) {
  if (seeksPrey(def)) return bestAim(world, def, at);
  const { ship } = world, now = placeOf(ship), here = stoppedShare(world, comesFrom(ship), def, at, dirX, dirY), best = { place: now, share: here };
  if (!def.jet && here > STAY) ship.places.forEach((bearing, place) => {
    if (place === now || best.share === 0) return;
    const share = stoppedShare(world, bearing, def, at, dirX, dirY);
    if (share < best.share - 1e-6 && share < here - GAIN) Object.assign(best, { place, share });
  });
  return best.place !== now && isTied(world) ? { place: now, share: here, later: best.share } : { ...best, later: best.share };
}

/** Where the ship is as a strike of `def` that aims for itself is fired at `at`, as far as one can tell now. */
export const aimsFrom = (world: World, def: StrikeDef, at: Point) => firesFrom(world, placeOf(world.ship), def, at);

/** Where a strike of `def` thrown at `at` along (dirX, dirY) will come from. */
export function sourceOf(world: World, def: StrikeDef, at: Point, dirX: number, dirY: number) {
  const { place } = bestPlace(world, def, at, dirX, dirY), { ship } = world;
  if (def.seek) return firesFrom(world, place, def, at);
  return place === ship.place ? ship : ship.places[place];
}

const NOTHING = { share: 0, later: 0 }, ALL = { share: 1, later: 1 }, asked = new WeakMap<World, { key: string; share: number; later: number; place: number }>(); // by world: it is asked for the same throw several times a frame
/** The share of strike `id`, thrown at `at`, that the roof or the land stops, and the one it would stop once nothing ties the ship: {share, later}; none for what is never refused, all of a pod for ground under it. */
export function lostShare(world: World, id: string, at: Point, dirX: number, dirY: number) {
  const def = world.arsenal[id];
  if (finds(def) || def.kind === 'armada') return NOTHING;
  if (inPods(def)) return underRoof(world, at.x, at.y) ? ALL : NOTHING;
  const key = [id, at.x.toFixed(1), at.y.toFixed(1), def.jet && `${dirX.toFixed(3)} ${dirY.toFixed(3)}`, world.roof?.up.join(''), placeOf(world.ship), isTied(world)].join();
  let last = asked.get(world);
  if (last?.key !== key) asked.set(world, last = { key, ...bestPlace(world, def, at, dirX, dirY) });
  return last;
}

/** What would stop it, once nothing ties the ship: 'roof' as long as any of it stands over the field, else 'land'. */
export const barrier = ({ roof }: World) => (roof?.up.includes(true) ? 'roof' : 'land');

/** Too much of it would be stopped: it is not called. */
export const outOfReach = (share: number) => share >= WARD.roof.refuse;
